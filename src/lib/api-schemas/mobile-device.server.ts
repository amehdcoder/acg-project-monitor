// Server-only: a joined phone's token, and the project workspace it is given. Joining, refreshing and saving go
// through the same Cloud functions the web's account-free collection uses (`project-enroll`, `project-collect`),
// so a phone and a browser are let in, limited and recorded by one set of rules.
import { apiError } from "@/lib/api-route";
import { NIGERIA_ADMIN_DATA } from "@/lib/nigeriaAdminData";

import { countQuestions, isDashboardForm, isFillable, toIso, toMobileGroups, toMobileTheme } from "./mobile";
import { ACCESS_ENDED, type DeviceWorkspaceShape } from "./mobile-device";
import { countMicroplanQuestions, MICROPLAN_FORM_NAME, MICROPLAN_FORM_VERSION, microplanGroups, scopedPlaces } from "./mobile-microplan";
import { NO_CHOICES, specialDesign, specialGroups, specialId, specialMeta, specialTheme, type FacilityRow } from "./mobile-special";
import { storedSpecialCode } from "./mobile-special.server";

export interface EdgeReply {
  status: number;
  body: Record<string, unknown>;
}

/** One call to a Cloud function, as a joined phone (its token) or as nobody yet (joining). */
export async function edge(name: "project-enroll" | "project-collect", body: unknown, token: string | null, forwardedFor: string | null = null): Promise<EdgeReply> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw apiError(503, "The server is not set up for project codes yet.");
  let reply: Response;
  try {
    reply = await fetch(`${url}/functions/v1/${name}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // Too many wrong codes are counted per phone, not per server.
        ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    throw apiError(502, "The server could not be reached just now. Try again.");
  }
  const parsed = (await reply.json().catch(() => ({}))) as unknown;
  return { status: reply.status, body: parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {} };
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface DeviceContext {
  deviceId: string;
  projectId: string;
  label: string;
  allowForms: boolean;
  allowSeeclear: boolean;
  allowMicroplanning: boolean;
  /** The project's collection account: what a joined phone's entries are saved under. */
  collectorUserId: string | null;
}

/**
 * Who a device token belongs to, by the rule of `verifyDeviceToken` in the Cloud functions: the device must not be
 * revoked, and its project's access must be on and not expired. Throws the refusal the phone shows.
 */
export async function deviceContext(token: string): Promise<DeviceContext> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const device = await supabaseAdmin.from("project_devices").select("device_id, project_id, label, revoked").eq("token_hash", await sha256Hex(token)).maybeSingle();
  if (device.error) throw device.error;
  if (!device.data || device.data.revoked) throw apiError(403, ACCESS_ENDED);
  const config = await supabaseAdmin
    .from("project_access_configs")
    .select("enabled, allow_forms, allow_seeclear, allow_microplanning, expires_at, collector_user_id")
    .eq("project_id", device.data.project_id)
    .maybeSingle();
  if (config.error) throw config.error;
  if (!config.data || !config.data.enabled) throw apiError(403, ACCESS_ENDED);
  if (config.data.expires_at && new Date(config.data.expires_at).getTime() <= Date.now()) throw apiError(403, ACCESS_ENDED);
  return {
    deviceId: device.data.device_id,
    projectId: device.data.project_id,
    label: device.data.label ?? "",
    allowForms: !!config.data.allow_forms,
    allowSeeclear: !!config.data.allow_seeclear,
    allowMicroplanning: !!config.data.allow_microplanning,
    collectorUserId: config.data.collector_user_id ?? null,
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

/** A purpose-built form in the shape every form is kept in on the phone. */
function special(code: string, project: { id: string; name: string }, facilities: FacilityRow[]): DeviceWorkspaceShape["forms"][number] | null {
  const meta = specialMeta(code);
  if (!meta) return null;
  const groups = specialGroups(code, { ...NO_CHOICES, facilities });
  return {
    id: specialId(code, project.id),
    name: meta.name,
    description: meta.description,
    projectId: project.id,
    projectName: project.name,
    questionCount: groups.reduce((sum, group) => sum + group.questions.filter((question) => question.type !== "note").length, 0),
    fillable: true,
    requireLocation: meta.requireLocation,
    updatedAt: meta.version,
    theme: specialTheme(code),
    groups,
    design: specialDesign(code, groups),
  };
}

/**
 * The reply of `project-enroll` (the project bundle the web caches) as what the phone keeps. Null when the reply
 * names no project. Forms the phone cannot fill in, and the Bloomberg, SARMAAN and SAIRF rows whose entries a
 * joined device cannot save, are left out rather than listed and refused later.
 */
export function toWorkspace(reply: Record<string, unknown>, label: string): DeviceWorkspaceShape | null {
  const bundle = isObject(reply["bundle"]) ? reply["bundle"] : {};
  const access = isObject(reply["access"]) ? reply["access"] : {};
  const row = isObject(bundle["project"]) ? bundle["project"] : null;
  if (!row || typeof row["id"] !== "string") return null;
  const project = { id: row["id"], name: typeof row["name"] === "string" && row["name"] ? row["name"] : "Project" };

  const forms: DeviceWorkspaceShape["forms"] = [];
  for (const form of Array.isArray(bundle["forms"]) ? bundle["forms"] : []) {
    if (!isObject(form) || typeof form["id"] !== "string") continue;
    // project-collect accepts only forms owned by the joined project, not shared grants.
    if (form["project_id"] !== project.id) continue;
    const name = typeof form["name"] === "string" ? form["name"] : "Form";
    const shaped = { name, settings: form["settings"], questions: form["questions"] };
    if (isDashboardForm(form["settings"]) || storedSpecialCode(shaped) || !isFillable(shaped)) continue;
    const groups = toMobileGroups(form["questions"]);
    const settings = isObject(form["settings"]) ? form["settings"] : null;
    forms.push({
      id: form["id"],
      name,
      description: typeof form["description"] === "string" ? form["description"] : null,
      projectId: project.id,
      projectName: project.name,
      questionCount: countQuestions(groups),
      fillable: true,
      requireLocation: settings?.["requireLocation"] === true,
      updatedAt: toIso(typeof form["updated_at"] === "string" ? form["updated_at"] : "2020-01-01T00:00:00.000Z"),
      groups,
      theme: toMobileTheme(form["settings"]),
    });
  }

  const eye = isObject(bundle["eyeReporting"]) ? bundle["eyeReporting"] : null;
  const facilities: FacilityRow[] = (Array.isArray(eye?.["facilities"]) ? eye["facilities"] : []).flatMap((item) =>
    isObject(item) && typeof item["id"] === "string" && typeof item["name"] === "string"
      ? [{ id: item["id"], name: item["name"], state: typeof item["state"] === "string" ? item["state"] : null, lga: typeof item["lga"] === "string" ? item["lga"] : null }]
      : [],
  );
  const codes = [...(access["allowSeeclear"] === true ? ["seeclear"] : []), ...(eye ? ["eye_daily", "eye_wg"] : [])];
  for (const code of codes) {
    const form = special(code, project, facilities);
    if (form) forms.push(form);
  }
  forms.sort((a, b) => a.name.localeCompare(b.name));

  const microplanning = isObject(bundle["microplanning"]) ? bundle["microplanning"] : null;
  const scope = isObject(microplanning?.["scope"]) ? microplanning["scope"] : {};
  return {
    project,
    label,
    access: {
      forms: access["allowForms"] === true,
      cases: access["allowCases"] === true,
      seeclear: access["allowSeeclear"] === true,
      microplanning: access["allowMicroplanning"] === true && !!microplanning,
      eyeReporting: !!eye,
    },
    forms,
    microplan:
      access["allowMicroplanning"] === true && microplanning
        ? {
            projectId: project.id,
            projectName: project.name,
            name: MICROPLAN_FORM_NAME,
            questionCount: countMicroplanQuestions(),
            updatedAt: MICROPLAN_FORM_VERSION,
            places: scopedPlaces(NIGERIA_ADMIN_DATA, { states: names(scope["states"]), lgas: names(scope["lgas"]), wards: names(scope["wards"]) }),
            groups: microplanGroups(),
          }
        : null,
    syncedAt: new Date().toISOString(),
  };
}

/** A joined phone as the one taking a quiz: each phone holds its own result, under the name given when joining. */
export interface DeviceActor {
  key: string;
  name: string;
  projectId: string;
}

/**
 * Whether the caller is a project's collection account, and then which joined phone is behind it. An ordinary
 * account gets null. A collection account must name its phone with the device token, which is checked again here,
 * so access that a supervisor has ended stops at once.
 */
export async function deviceActor(userId: string, token: string | null | undefined): Promise<DeviceActor | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const owned = await supabaseAdmin.from("project_access_configs").select("project_id").eq("collector_user_id", userId).limit(1).maybeSingle();
  if (owned.error) throw owned.error;
  if (!owned.data) return null;
  if (!token) throw apiError(403, ACCESS_ENDED);
  const context = await deviceContext(token);
  if (context.collectorUserId !== userId) throw apiError(403, ACCESS_ENDED);
  return { key: `device:${context.deviceId}`, name: context.label.trim() || "This phone", projectId: context.projectId };
}

export interface CollectorSession {
  userId: string;
  accessToken: string;
  /** When the access lapses, in milliseconds since 1970. */
  expiresAt: number;
}

const NOT_READY = "This project's account-free access is not fully set up yet. Ask your supervisor to save the project's access settings again.";
const sessions = new Map<string, CollectorSession>();
const minting = new Map<string, Promise<CollectorSession>>();

/**
 * Short-lived access as the project's collection account, for a joined phone whose token was just checked. Records
 * and Quizzes then run through the same operations and the same database rules as for a signed-in member. The
 * collection account is made a member of its own project (and of no other) the first time this is asked.
 * Phones of one project share the access while it has a good while left, so sign-in limits are never reached.
 */
export async function collectorSession(context: DeviceContext): Promise<CollectorSession> {
  const userId = context.collectorUserId;
  if (!userId) throw apiError(409, NOT_READY);
  const held = sessions.get(context.projectId);
  if (held && held.userId === userId && held.expiresAt - Date.now() > 20 * 60_000) return held;
  const running = minting.get(context.projectId);
  if (running) return running;
  const mint = (async (): Promise<CollectorSession> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createClient } = await import("@supabase/supabase-js");
    const [user, profile, assignment, project, config] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(userId),
      supabaseAdmin.from("profiles").select("is_active, approval_status").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("user_project_assignments").select("id").eq("user_id", userId).eq("project_id", context.projectId).limit(1),
      supabaseAdmin.from("projects").select("name").eq("id", context.projectId).maybeSingle(),
      supabaseAdmin.from("project_access_configs").select("created_by").eq("project_id", context.projectId).maybeSingle(),
    ]);
    const email = user.data.user?.email;
    if (user.error || !email) throw apiError(409, NOT_READY);
    for (const read of [profile, assignment, project, config]) if (read.error) throw read.error;
    // An administrator who switched the collection account off has switched joined phones' Records and Quizzes off.
    if (profile.data && profile.data.is_active === false) throw apiError(403, "Records and Quizzes are switched off for joined phones in this project. Ask your supervisor.");
    if (!profile.data) {
      const made = await supabaseAdmin.from("profiles").insert({ user_id: userId, email, first_name: "Open Collection", last_name: project.data?.name ?? "Project", is_active: true, approval_status: "approved" });
      if (made.error && made.error.code !== "23505") throw made.error;
    } else if (profile.data.approval_status !== "approved") {
      const approved = await supabaseAdmin.from("profiles").update({ approval_status: "approved" }).eq("user_id", userId);
      if (approved.error) throw approved.error;
    }
    if (!assignment.data?.length) {
      const joined = await supabaseAdmin.from("user_project_assignments").insert({ user_id: userId, project_id: context.projectId, assigned_by: config.data?.created_by ?? userId });
      if (joined.error && joined.error.code !== "23505") throw joined.error;
    }

    const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    const hash = link.data.properties?.hashed_token;
    if (link.error || !hash) throw apiError(502, "The project could not be opened just now. Try again.");
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw apiError(503, "The server is not set up for project codes yet.");
    const anon = createClient(url, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } });
    const opened = await anon.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
    const session = opened.data.session;
    if (opened.error || !session?.access_token) throw apiError(502, "The project could not be opened just now. Try again.");
    const made: CollectorSession = { userId, accessToken: session.access_token, expiresAt: (session.expires_at ?? Math.floor(Date.now() / 1000) + 3000) * 1000 };
    sessions.set(context.projectId, made);
    return made;
  })();
  minting.set(context.projectId, mint);
  try {
    return await mint;
  } finally {
    minting.delete(context.projectId);
  }
}
