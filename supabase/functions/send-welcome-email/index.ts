// Sends a branded welcome email to a newly signed-up user via Hostinger SMTP.
import { invokeSmtp } from "../_shared/sendSmtp.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { renderBrandEmail } from "../_shared/amehnitiesEmail.ts";
import { guardRequest } from "../_shared/authGuard.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const guard = await guardRequest(req, corsHeaders, { requireAdmin: false });
  if (guard.response) return guard.response;
  try {
    const { email, firstName, designationLabel, username, password } = await req.json();
    if (!email) {
      return new Response(JSON.stringify({ error: "email is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Non-service callers may only send a welcome email to their own address
    // (self-signup) unless they are an admin/owner.
    if (!guard.viaService && guard.userId) {
      const authz = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
      const [{ data: prof }, { data: roles }] = await Promise.all([
        authz.from("profiles").select("email, is_owner, is_co_owner").eq("user_id", guard.userId).maybeSingle(),
        authz.from("user_roles").select("role").eq("user_id", guard.userId),
      ]);
      const isAdmin = !!prof?.is_owner || !!prof?.is_co_owner ||
        (roles ?? []).some((r: { role: string }) => r.role === "super_admin" || r.role === "systems_admin");
      const sameEmail = (prof?.email ?? "").trim().toLowerCase() === String(email).trim().toLowerCase();
      let knownAccount = sameEmail;
      if (isAdmin && !sameEmail) {
        const { data: target } = await authz.from("profiles").select("user_id")
          .ilike("email", String(email).trim()).limit(1).maybeSingle();
        knownAccount = !!target;
      }
      if (!knownAccount) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const h = (v: unknown) => String(v ?? "").slice(0, 200).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
    const name = h(String(firstName ?? "").trim()) || "there";
    const role = designationLabel ? ` as <b>${h(designationLabel)}</b>` : "";
    const credsBlock = (username || password) ? `
      <p>For your records, here are your sign-in credentials:</p>
      <table cellpadding="8" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb;font-size:14px;margin:8px 0 16px;">
        <tr><td style="color:#6b7280;">Username</td><td style="font-weight:600;color:#111827;">${h(username ?? email)}</td></tr>
        <tr><td style="color:#6b7280;">Password</td><td style="font-weight:600;color:#111827;">${h(password ?? "")}</td></tr>
      </table>
      <p style="font-size:13px;color:#6b7280;">For your security, please sign in and change your password at your earliest convenience.</p>
    ` : "";

    const html = renderBrandEmail({
      heading: `Welcome to Amehnities, ${name}!`,
      intro:
        "Thank you for joining the Amehnities community of public-health monitors, supervisors and researchers.",
      body: `
        <p>Your account has been created${role}. Our administrators are reviewing your registration and you will be notified the moment access is approved.</p>
        ${credsBlock}
        <p>Amehnities is built to make every household visit, every form, and every follow-up count — turning frontline observations into decisions that improve lives.</p>
        <p>If you ever need help, simply reply to this email — we read every message personally.</p>
      `,
      ctaLabel: "Visit Amehnities",
      ctaUrl: "https://www.amehnities.org",
      closing:
        "We are honoured to have you with us. Together, we are building healthier, better-served communities.",
    });

    const supabase = createClient(supabaseUrl, serviceKey);
    const { error } = await invokeSmtp( {
      body: {
        to: email,
        subject: "Welcome to Amehnities",
        html,
      },
    });
    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-welcome-email error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
