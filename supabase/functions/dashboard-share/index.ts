// Dashboard Share & Permissions engine — public token resolver + OTP gate.
//
// Actions (POST body { action }):
//   - "resolve":     { token, sessionToken? }  -> share metadata + access decision
//   - "request-otp": { token, email }          -> emails a 6-digit code
//   - "verify-otp":  { token, email, code }    -> returns a long-lived sessionToken
//
// Access modes:
//   public          -> anyone with the link (granted immediately)
//   external_emails -> email must be on the allow-list AND verified via OTP
//   internal_roles  -> requester must be signed in with an allowed app role
//
// This function runs with verify_jwt = false so anonymous visitors can resolve
// public/external shares. All privileged reads use the service-role client.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SHARE_SECRET = Deno.env.get("DASHBOARD_SHARE_SECRET")!;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes to enter the code
const MAX_OTP_ATTEMPTS = 6;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// ---- crypto helpers ------------------------------------------------------
const enc = new TextEncoder();

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(input: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(SHARE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(input));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function b64url(obj: unknown): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): unknown {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  return JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad));
}

// A share session is an HMAC-signed payload the viewer stores locally.
// It carries no expiry — access ends only when the admin revokes the share.
async function issueSession(shareId: string, email: string): Promise<string> {
  const payload = b64url({ sid: shareId, email, iat: Date.now() });
  const sig = await hmac(payload);
  return `${payload}.${sig}`;
}
async function verifySession(sessionToken: string, shareId: string): Promise<string | null> {
  try {
    const [payload, sig] = sessionToken.split(".");
    if (!payload || !sig) return null;
    if ((await hmac(payload)) !== sig) return null;
    const data = b64urlDecode(payload) as { sid: string; email: string };
    if (data.sid !== shareId) return null;
    return data.email;
  } catch {
    return null;
  }
}

function shareIsLive(share: { is_active: boolean; expires_at: string | null }): boolean {
  if (!share.is_active) return false;
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) return false;
  return true;
}

function publicShare(share: any) {
  return {
    dashboard_id: share.dashboard_id,
    project_id: share.project_id,
    access_type: share.access_type,
    label: share.label,
    expires_at: share.expires_at,
    form_id: share.form_id,
    form_name: share.form_name,
    form_snapshot: share.form_snapshot,
  };
}

async function getUserFromAuthHeader(req: Request): Promise<{ id: string } | null> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "");
  if (token === ANON_KEY || token === SERVICE_KEY) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.getClaims(token);
  const sub = data?.claims?.sub as string | undefined;
  if (error || !sub) return null;
  return { id: sub };
}

async function userAllowedByRole(userId: string, allowedRoles: string[]): Promise<boolean> {
  const { data: act } = await admin.from("profiles").select("is_active, is_owner").eq("user_id", userId).maybeSingle();
  if (!act || (act.is_active === false && !act.is_owner)) return false;
  // Dashboard admins can always view.
  const { data: isAdmin } = await admin.rpc("is_dashboard_admin", { _user_id: userId });
  if (isAdmin) return true;
  if (!allowedRoles.length) return false;

  const { data: profile } = await admin
    .from("profiles")
    .select("is_owner, is_co_owner, is_active")
    .eq("user_id", userId)
    .maybeSingle();
  if (!profile || (profile.is_active === false && !profile.is_owner)) return false;
  if (profile?.is_owner && allowedRoles.includes("owner")) return true;
  if (profile?.is_co_owner && allowedRoles.includes("co_owner")) return true;

  const { data: roles } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  return (roles ?? []).some((r: { role: string }) => allowedRoles.includes(r.role));
}

// Tables a shared (read-only) viewer is permitted to query. These are exactly
// the tables the shareable supervisory dashboards read from. Any other table
// is rejected so a share link can never be used to exfiltrate unrelated data.
const SHARED_READ_TABLES = new Set<string>([
  "irf_reports",
  "acsm_reports",
  "sbc_reports",
  "seeclear_monitoring",
  "form_submissions",
  "forms",
  "profiles",
  "projects",
  "household_coverage_surveys",
  "user_project_assignments",
  "sarmaan_acsm_archived_submissions",
  "ces_household_visits",
  "ces_surveys",
  "mda_tile_icons",
]);

// Each share may read only the tables its own dashboard renders, so a link for
// one dashboard can never be used to browse another dashboard's data.
const COMMON_SHARE_TABLES = ["profiles", "projects", "user_project_assignments"];
const DASHBOARD_TABLES: Record<string, Set<string>> = {
  sairf: new Set([...COMMON_SHARE_TABLES, "irf_reports", "acsm_reports", "sbc_reports", "seeclear_monitoring"]),
  mda_supervisory: new Set([...COMMON_SHARE_TABLES, "forms", "form_submissions", "household_coverage_surveys", "ces_household_visits", "ces_surveys", "mda_tile_icons"]),
  sarmaan_supervisory: new Set([...COMMON_SHARE_TABLES, "forms", "form_submissions", "sarmaan_acsm_archived_submissions"]),
  sarmaan_acsm: new Set([...COMMON_SHARE_TABLES, "forms", "form_submissions", "sarmaan_acsm_archived_submissions"]),
};

// PostgREST query-builder methods a shared viewer may chain. Read-only filters
// and ordering only — never insert/update/delete/rpc.
const SHARED_FILTER_METHODS = new Set<string>([
  "eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in",
  "contains", "containedBy", "overlaps", "not", "filter", "or", "match",
]);

// For each shareable table, the column that scopes rows to a project. Every
// query is force-filtered to the share's own project_id on this column so a
// share link can never read another project's rows. `projects` is scoped by
// its own primary key. Tables without a project dimension (lookup/config only)
// are listed with `null` and must never expose per-user PII.
const TABLE_PROJECT_COLUMN: Record<string, string | null> = {
  irf_reports: "project_id",
  acsm_reports: "project_id",
  sbc_reports: "project_id",
  seeclear_monitoring: "project_id",
  form_submissions: "project_id",
  forms: "project_id",
  projects: "id",
  household_coverage_surveys: "project_id",
  user_project_assignments: "project_id",
  sarmaan_acsm_archived_submissions: "project_id",
  ces_household_visits: "project_id",
  ces_surveys: "project_id",
  profiles: null,
  mda_tile_icons: null,
};

// Columns that must never be returned to an external/public shared viewer,
// per table. Sensitive PII (emails, phone numbers) is stripped from any
// selection so it cannot leak through a share link.
const TABLE_BLOCKED_COLUMNS: Record<string, Set<string>> = {
  profiles: new Set([
    "email", "phone", "phone_number", "personal_email", "whatsapp",
    "date_of_birth", "address", "nin", "bvn", "bank_account",
    "alternate_email", "alternate_phone", "device_phone_number",
    "last_ip_address", "device_info", "last_device_type", "notification_preferences",
  ]),
};

// Only these columns of `profiles` may be read via a share link (names used to
// label charts). Everything else — especially contact details — is withheld.
const PROFILES_ALLOWED_COLUMNS = new Set<string>([
  "id", "user_id", "first_name", "last_name",
  "designation", "avatar_url",
]);

// Contact/identity fields are never returned through a share link, whatever
// columns were requested. Matches top-level keys on every shared table.
const CONTACT_KEY_RE = /(phone|email|whatsapp|\bnin\b|bvn|bank|account_number|address|date_of_birth|ip_address)/i;
function stripRow(table: string, row: unknown): unknown {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
    if (table === "profiles" && !PROFILES_ALLOWED_COLUMNS.has(k)) continue;
    if (CONTACT_KEY_RE.test(k)) continue;
    out[k] = v;
  }
  return out;
}
function stripContactFields(table: string, data: unknown): unknown {
  return Array.isArray(data) ? data.map((r) => stripRow(table, r)) : stripRow(table, data);
}

function sanitizeColumns(table: string, columns: string): string {
  if (columns === "*" || columns.trim() === "") {
    if (table === "profiles") return [...PROFILES_ALLOWED_COLUMNS].join(",");
    return "*";
  }
  const blocked = TABLE_BLOCKED_COLUMNS[table];
  const requested = columns.split(",").map((c) => c.trim()).filter(Boolean);
  let allowed = requested;
  if (table === "profiles") {
    allowed = requested.filter((c) => {
      const base = c.split(":")[0].trim();
      return PROFILES_ALLOWED_COLUMNS.has(base);
    });
    if (!allowed.length) allowed = [...PROFILES_ALLOWED_COLUMNS];
  } else if (blocked) {
    allowed = requested.filter((c) => !blocked.has(c.split(":")[0].trim()));
  }
  return allowed.join(",");
}

/**
 * Embedded PostgREST resources (`form_submissions?select=*,profiles(email)`)
 * bypass BOTH the per-table column allow-list and the project scoping applied
 * to the top-level table, so a share link could otherwise join out to the full
 * platform user directory. Share links are flat reads only: any selection that
 * contains an embedded resource, a JSON path, a cast or a hint is rejected.
 */
function rejectEmbeddedSelect(columns: string): string | null {
  if (columns.includes("(") || columns.includes(")")) {
    return "Embedded/related-table selections are not allowed on share links";
  }
  if (columns.includes("!") || columns.includes("->") || columns.includes("::")) {
    return "Only plain column selections are allowed on share links";
  }
  return null;
}

/**
 * Filters may also reference an embedded relation (`profiles.email=eq...`) or
 * smuggle one through `or(...)`. Reject any filter argument that names a table
 * we do not scope, so filtering can never traverse out of the shared project.
 */
function rejectUnsafeFilterArgs(args: unknown[]): string | null {
  for (const a of args) {
    if (typeof a !== "string") continue;
    if (/\b(profiles|user_roles|auth\.users)\b/i.test(a)) {
      return "Filters may not reference the user directory";
    }
  }
  return null;
}


// Decide whether a request carries a valid, live grant for this share.
async function isShareGranted(
  share: any,
  req: Request,
  sessionToken: string,
): Promise<boolean> {
  if (share.access_type === "public") return true;
  if (share.access_type === "internal_roles") {
    const user = await getUserFromAuthHeader(req);
    if (!user) return false;
    return await userAllowedByRole(user.id, share.allowed_roles ?? []);
  }
  // external_emails
  if (!sessionToken) return false;
  const email = await verifySession(sessionToken, share.id);
  if (!email) return false;
  const allow = (share.allowed_emails ?? []).map((e: string) => e.toLowerCase());
  return allow.includes(email.toLowerCase());
}



Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const action = String(body?.action ?? "");
  const token = String(body?.token ?? "").trim();
  if (!token) return json({ error: "Missing share token" }, 400);

  const { data: share, error: shareErr } = await admin
    .from("dashboard_shares")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (shareErr) return json({ error: "Lookup failed" }, 500);
  if (!share) return json({ status: "not_found" }, 404);
  if (!shareIsLive(share)) return json({ status: "revoked" }, 200);

  // ---- RESOLVE ----------------------------------------------------------
  if (action === "resolve") {
    if (share.access_type === "public") {
      return json({ status: "granted", share: publicShare(share) });
    }

    if (share.access_type === "internal_roles") {
      const user = await getUserFromAuthHeader(req);
      if (!user) return json({ status: "needs_login", share: publicShare(share) });
      const ok = await userAllowedByRole(user.id, share.allowed_roles ?? []);
      return ok
        ? json({ status: "granted", share: publicShare(share) })
        : json({ status: "forbidden", share: publicShare(share) });
    }

    // external_emails
    const sessionToken = String(body?.sessionToken ?? "");
    if (sessionToken) {
      const email = await verifySession(sessionToken, share.id);
      const allow = (share.allowed_emails ?? []).map((e: string) => e.toLowerCase());
      if (email && allow.includes(email.toLowerCase())) {
        return json({ status: "granted", share: publicShare(share) });
      }
    }
    return json({ status: "needs_otp", share: publicShare(share) });
  }

  // ---- QUERY (read-only data proxy) -------------------------------------
  // Lets an authorized shared viewer read the exact tables the supervisory
  // dashboards need, using the service role so anonymous RLS never applies.
  // Access is only granted when the share is live AND the request carries a
  // valid grant (public link, verified OTP session, or allowed internal role).
  if (action === "query") {
    const sessionToken = String(body?.sessionToken ?? "");
    const granted = await isShareGranted(share, req, sessionToken);
    if (!granted) return json({ error: "Forbidden", data: null }, 403);

    const table = String(body?.table ?? "");
    if (!SHARED_READ_TABLES.has(table) || !DASHBOARD_TABLES[String(share.dashboard_id)]?.has(table)) {
      return json({ error: `Table "${table}" is not shareable`, data: null }, 403);
    }

    // Column selection is sanitized so sensitive PII (profile emails/phones)
    // can never be returned through a share link.
    const rawColumns = typeof body?.columns === "string" ? body.columns : "*";
    const embedErr = rejectEmbeddedSelect(rawColumns);
    if (embedErr) return json({ error: embedErr, data: null }, 403);
    const columns = sanitizeColumns(table, rawColumns);
    const rawSelectOptions = body?.selectOptions && typeof body.selectOptions === "object"
      ? body.selectOptions as Record<string, unknown> : undefined;
    // Only `count`/`head` are honoured — never a referenced-table traversal.
    const selectOptions = rawSelectOptions
      ? { count: rawSelectOptions.count, head: rawSelectOptions.head } as any
      : undefined;
    const filters = Array.isArray(body?.filters) ? body.filters : [];
    const order = Array.isArray(body?.order) ? body.order : [];


    // Every query is scoped to the share's own project. Tables without a
    // project dimension that could expose per-user PII (e.g. profiles) are
    // rejected unless the share is tied to a project we can join against.
    const scopeColumn = TABLE_PROJECT_COLUMN[table];
    const shareProjectId = share.project_id ?? null;

    if (scopeColumn && !shareProjectId) {
      return json({ error: "This share is not scoped to a project", data: null }, 403);
    }

    // `profiles` has no project column, so it is scoped by joining through
    // user_project_assignments: a share link may only see the directory of the
    // project it was created for — never the whole organization.
    let profileUserIds: string[] | null = null;
    if (table === "profiles") {
      if (!shareProjectId) {
        return json({ error: "This share is not scoped to a project", data: null }, 403);
      }
      const { data: members, error: memberErr } = await admin
        .from("user_project_assignments")
        .select("user_id")
        .eq("project_id", shareProjectId);
      if (memberErr) return json({ error: memberErr.message, data: null }, 400);
      profileUserIds = Array.from(
        new Set((members ?? []).map((m: { user_id: string }) => m.user_id).filter(Boolean)),
      );
      if (!profileUserIds.length) return json({ data: [], count: 0, error: null });
    }

    try {
      let q: any = admin.from(table).select(columns, selectOptions);

      // Force project scoping server-side so a viewer can never widen the
      // query to another project's rows.
      if (scopeColumn && shareProjectId) {
        q = q.eq(scopeColumn, shareProjectId);
      }
      if (profileUserIds) {
        q = q.in("user_id", profileUserIds);
      }


      for (const f of filters) {
        const method = String(f?.method ?? "");
        if (!SHARED_FILTER_METHODS.has(method)) {
          return json({ error: `Filter "${method}" not allowed`, data: null }, 403);
        }
        // `profiles` is the only PII-bearing table here; disallow the
        // composable/raw filter forms that could reach beyond the
        // project-member id list enforced above.
        if (table === "profiles" && ["or", "not", "filter", "match"].includes(method)) {
          return json({ error: `Filter "${method}" not allowed on profiles`, data: null }, 403);
        }
        const args = Array.isArray(f?.args) ? f.args : [];
        const argErr = rejectUnsafeFilterArgs(args);
        if (argErr) return json({ error: argErr, data: null }, 403);
        q = q[method](...args);
      }

      for (const o of order) {
        const column = String(o?.column ?? "");
        if (column.includes(".") || column.includes("(")) {
          return json({ error: "Ordering by a related table is not allowed", data: null }, 403);
        }
        const opts = o?.options && typeof o.options === "object"
          ? { ascending: (o.options as any).ascending, nullsFirst: (o.options as any).nullsFirst }
          : undefined;
        q = q.order(column, opts as any);
      }

      if (typeof body?.rangeFrom === "number" && typeof body?.rangeTo === "number") {
        q = q.range(body.rangeFrom, body.rangeTo);
      }
      if (typeof body?.limit === "number") q = q.limit(body.limit);
      if (body?.single === "maybe") q = q.maybeSingle();
      else if (body?.single === "single") q = q.single();

      const { data, error, count } = await q;
      if (error) return json({ error: error.message, data: null }, 400);
      return json({ data: stripContactFields(table, data), count: count ?? null, error: null });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e), data: null }, 400);
    }
  }



  // ---- REQUEST OTP ------------------------------------------------------
  if (action === "request-otp") {
    if (share.access_type !== "external_emails") return json({ error: "OTP not applicable" }, 400);
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return json({ error: "Invalid email address" }, 400);

    const allow = (share.allowed_emails ?? []).map((e: string) => e.toLowerCase());
    if (!allow.includes(email)) {
      // Do not reveal the allow-list; respond as if sent.
      return json({ status: "sent" });
    }

    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    const code_hash = await sha256Hex(`${email}:${code}:${SHARE_SECRET}`);

    await admin
      .from("dashboard_share_otps")
      .update({ consumed: true })
      .eq("share_id", share.id)
      .eq("email", email)
      .eq("consumed", false);

    await admin.from("dashboard_share_otps").insert({
      share_id: share.id,
      email,
      code_hash,
      expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    });

    const label = share.label || "a shared dashboard";
    const html = `
      <div style="margin:0;padding:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;">
          <div style="background:linear-gradient(135deg,#0c2340,#1a4a6e);padding:26px 32px;">
            <p style="margin:0;color:#93c5fd;font-size:12px;letter-spacing:1px;text-transform:uppercase;">Amehnities · Secure Dashboard Access</p>
            <h1 style="margin:8px 0 0;color:#ffffff;font-size:20px;">Your one-time verification code</h1>
          </div>
          <div style="padding:32px;">
            <p style="margin:0 0 14px;color:#334155;font-size:15px;line-height:1.6;">
              Use the code below to open <strong style="color:#0c2340;">${label}</strong>. It expires in 10 minutes.
            </p>
            <div style="text-align:center;margin:24px 0;">
              <span style="display:inline-block;background:#ecfeff;border:1px solid #a5f3fc;color:#0c2340;font-size:34px;font-weight:800;letter-spacing:10px;padding:16px 28px;border-radius:12px;">${code}</span>
            </div>
            <p style="margin:0;color:#64748b;font-size:13px;line-height:1.6;">
              If you didn't request this, you can safely ignore this email.
            </p>
          </div>
          <div style="background:#0c2340;padding:16px 32px;">
            <p style="margin:0;color:#93a4bd;font-size:12px;">Amehnities — HANDS Nigeria monitoring platform</p>
          </div>
        </div>
      </div>`;

    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/send-email-smtp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SERVICE_KEY}`,
          "x-worker-secret": Deno.env.get("CRON_SECRET") ?? "",
        },
        body: JSON.stringify({
          to: email,
          subject: `Your dashboard access code: ${code}`,
          html,
        }),
      });
      if (!res.ok) {
        const detail = await res.text();
        console.error("OTP email send failed", res.status, detail);
        return json({ error: "Could not send verification email" }, 502);
      }
    } catch (e) {
      console.error("OTP email error", e);
      return json({ error: "Could not send verification email" }, 502);
    }

    return json({ status: "sent" });
  }

  // ---- VERIFY OTP -------------------------------------------------------
  if (action === "verify-otp") {
    if (share.access_type !== "external_emails") return json({ error: "OTP not applicable" }, 400);
    const email = String(body?.email ?? "").trim().toLowerCase();
    const code = String(body?.code ?? "").trim();
    if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) {
      return json({ status: "invalid" });
    }

    const { data: otp } = await admin
      .from("dashboard_share_otps")
      .select("*")
      .eq("share_id", share.id)
      .eq("email", email)
      .eq("consumed", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otp) return json({ status: "invalid" });
    if (new Date(otp.expires_at).getTime() <= Date.now()) return json({ status: "expired" });
    if (otp.attempts >= MAX_OTP_ATTEMPTS) return json({ status: "too_many_attempts" });

    const expected = await sha256Hex(`${email}:${code}:${SHARE_SECRET}`);
    if (expected !== otp.code_hash) {
      await admin
        .from("dashboard_share_otps")
        .update({ attempts: otp.attempts + 1 })
        .eq("id", otp.id);
      return json({ status: "invalid" });
    }

    await admin.from("dashboard_share_otps").update({ consumed: true }).eq("id", otp.id);
    const sessionToken = await issueSession(share.id, email);
    return json({ status: "granted", sessionToken, share: publicShare(share) });
  }

  return json({ error: "Unknown action" }, 400);
});
