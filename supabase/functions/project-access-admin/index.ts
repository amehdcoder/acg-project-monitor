// Owner/admin management of a project's account-free (QR) collection access.
//
// Handles: reading the current configuration, enabling/updating it, rotating
// the join code, and revoking devices. Join codes, PINs and device tokens are
// only ever stored hashed; the plain join code is kept so the owner can display
// the QR card, but it is never readable from the browser client directly.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { admin, normalizeCode, sha256Hex } from "../_shared/deviceAccess.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length])
    .join("");

type Caller = { userId: string } | { refusal: "sign_in_required" | "not_authorized" };

/**
 * Who is asking, and may they manage this project's collection access?
 *
 * The sign-in is checked with the server's own key, so it works whichever
 * browser key format the project uses, and "not signed in" is told apart from
 * "signed in, but not allowed" so the panel can say what to do next.
 */
async function requireProjectManager(req: Request, projectId: string): Promise<Caller> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  // Three dot-separated parts: a person's sign-in, never the app's own browser key.
  if (token.split(".").length !== 3) return { refusal: "sign_in_required" };

  const db = admin();
  const { data: userData, error: userError } = await db.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return { refusal: "sign_in_required" };

  const { data: isAdminRes } = await db.rpc("is_admin", { _user_id: userId });
  if (isAdminRes === true) return { userId };

  // Platform owners and co-owners manage every project's collection access.
  const { data: isOwnerRes } = await db.rpc("is_owner_or_co_owner", { _user_id: userId });
  if (isOwnerRes === true) return { userId };

  const { data: project } = await db
    .from("projects")
    .select("created_by")
    .eq("id", projectId)
    .maybeSingle();
  return project?.created_by === userId ? { userId } : { refusal: "not_authorized" };
}

/** Look an existing collection account up by e-mail, cheaply then exhaustively. */
async function findUserByEmail(email: string): Promise<string | null> {
  const db = admin();
  const target = email.toLowerCase();

  // The indexed profiles row is the fast path on a workspace with many users.
  const { data: profile } = await db
    .from("profiles")
    .select("user_id")
    .ilike("email", target)
    .maybeSingle();
  if (profile?.user_id) return profile.user_id as string;

  for (let page = 1; page <= 25; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    const users = data?.users ?? [];
    const match = users.find((u: any) => String(u.email ?? "").toLowerCase() === target);
    if (match) return match.id;
    if (users.length < 200) break;
  }
  return null;
}

/** One hidden collection account per project keeps every existing FK and RLS rule intact. */
async function ensureCollectorUser(projectId: string, projectName: string, existing: string | null) {
  const db = admin();
  if (existing) {
    const { data } = await db.auth.admin.getUserById(existing);
    if (data?.user) return existing;
  }
  const email = `collect+${projectId}@devices.amehnities.org`;

  const password = crypto.randomUUID() + crypto.randomUUID();
  const { data: created, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Open Collection — ${projectName}`, open_collection_project: projectId },
  });
  if (created?.user?.id) return created.user.id;

  // Already provisioned by an earlier save — reuse it.
  const found = await findUserByEmail(email);
  if (found) return found;
  throw new Error(error?.message || "collector_account_failed");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "get");
    const projectId = String(body.projectId ?? "");
    if (!projectId) return json({ error: "project_required" }, 400);

    const caller = await requireProjectManager(req, projectId);
    if ("refusal" in caller) {
      return caller.refusal === "sign_in_required"
        ? json({ error: "sign_in_required", detail: "Your sign-in has expired. Sign out, sign in again, then retry." }, 401)
        : json({ error: "not_authorized", detail: "Only an administrator or the project's creator can change account-free collection." }, 403);
    }
    const userId = caller.userId;

    const db = admin();
    const loadConfig = async () => {
      const { data } = await db
        .from("project_access_configs")
        .select("*")
        .eq("project_id", projectId)
        .maybeSingle();
      return data;
    };

    if (action === "get") {
      const config = await loadConfig();
      const { data: devices } = await db
        .from("project_devices")
        .select("id, device_id, label, revoked, records_sent, last_seen_at, enrolled_at")
        .eq("project_id", projectId)
        .order("enrolled_at", { ascending: false });
      return json({ config: config ?? null, devices: devices ?? [] });
    }

    if (action === "save") {
      const { data: project } = await db
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .maybeSingle();
      const existing = await loadConfig();

      const enabled = body.enabled !== false;
      const allowForms = body.allowForms !== false;
      const allowCases = body.allowCases === true;
      const allowSeeclear = body.allowSeeclear === true;
      const allowMicroplanning = body.allowMicroplanning === true;
      const expiresAt = body.expiresAt ? new Date(body.expiresAt).toISOString() : null;

      const rotate = body.rotateCode === true || !existing;
      const joinCode = rotate ? makeCode() : existing?.join_code || makeCode();

      let pinHash = existing?.pin_hash ?? null;
      if (body.pin === null) pinHash = null;
      else if (typeof body.pin === "string" && body.pin.trim()) pinHash = await sha256Hex(body.pin.trim());

      // The owner's choices are written FIRST and never depend on provisioning
      // the hidden collection account — a slow or refused account creation must
      // never make it look as though the settings were never saved.
      const payload = {
        project_id: projectId,
        enabled,
        join_code: joinCode,
        code_hash: await sha256Hex(normalizeCode(joinCode)),
        pin_hash: pinHash,
        allow_forms: allowForms,
        allow_cases: allowCases,
        allow_seeclear: allowSeeclear,
        allow_microplanning: allowMicroplanning,
        expires_at: expiresAt,
        collector_user_id: existing?.collector_user_id ?? null,
        created_by: existing?.created_by ?? userId,
      };

      const { data, error } = await db
        .from("project_access_configs")
        .upsert(payload, { onConflict: "project_id" })
        .select("*")
        .maybeSingle();
      if (error) return json({ error: "save_failed", detail: error.message }, 500);

      let config = data;
      let warning: string | null = null;
      if (enabled) {
        try {
          const collectorUserId = await ensureCollectorUser(
            projectId,
            project?.name ?? "Project",
            existing?.collector_user_id ?? null,
          );
          if (collectorUserId && collectorUserId !== data?.collector_user_id) {
            const { data: patched } = await db
              .from("project_access_configs")
              .update({ collector_user_id: collectorUserId })
              .eq("project_id", projectId)
              .select("*")
              .maybeSingle();
            if (patched) config = patched;
          }
        } catch (accountError) {
          console.error("collector account provisioning failed", accountError);
          warning =
            "Settings were saved, but the collection account could not be prepared yet. Save again to retry before collectors send records.";
        }
      }

      // Rotating the code invalidates every device that joined with the old one.
      if (rotate && existing) {
        await db.from("project_devices").update({ revoked: true }).eq("project_id", projectId);
      }
      return json({ config, warning });
    }

    if (action === "revoke_device") {
      const deviceRowId = String(body.deviceRowId ?? "");
      if (!deviceRowId) return json({ error: "device_required" }, 400);
      await db
        .from("project_devices")
        .update({ revoked: body.revoked === false ? false : true })
        .eq("id", deviceRowId)
        .eq("project_id", projectId);
      return json({ ok: true });
    }

    if (action === "revoke_all") {
      await db.from("project_devices").update({ revoked: true }).eq("project_id", projectId);
      return json({ ok: true });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    console.error("project-access-admin error", e);
    // Surface the real reason so the panel can tell the owner what to fix.
    return json({ error: "unexpected_error", detail: String((e as Error)?.message || e) }, 500);
  }
});
