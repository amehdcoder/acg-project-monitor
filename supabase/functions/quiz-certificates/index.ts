import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { certificateLayoutValid, certificatePasses, type CertificateLayout } from "../_shared/quizCertificates.ts";
import { renderQuizCertificate } from "../_shared/renderQuizCertificate.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !key) return json({ error: "Certificate service unavailable" }, 503);
    const client = createClient(url, key, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false } });
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) return json({ error: "Sign in to generate certificates" }, 401);
    const { data: admin, error: roleError } = await client.rpc("is_admin", { _user_id: auth.user.id });
    if (roleError || !admin) return json({ error: "Quiz administrator access required" }, 403);
    const body = await req.json();
    if (!uuid.test(body.quiz_id ?? "") || !Array.isArray(body.result_ids) || body.result_ids.length < 1 || body.result_ids.length > 20 || body.result_ids.some((id: unknown) => typeof id !== "string" || !uuid.test(id)) || new Set(body.result_ids).size !== body.result_ids.length) return json({ error: "Select 1–20 unique recipients per batch" }, 400);
    const { data: quiz, error: quizError } = await client.from("quizzes").select("id,title,passing_score").eq("id", body.quiz_id).single();
    if (quizError || !quiz) return json({ error: "Quiz unavailable" }, 404);
    const { data: settings, error: settingsError } = await client.from("quiz_certificate_settings").select("template_id,assessment_type,layout").eq("quiz_id", quiz.id).single();
    if (settingsError || !settings) return json({ error: "Save a certificate template for this quiz first" }, 400);
    const { data: template, error: templateError } = await client.from("quiz_certificate_templates").select("storage_path,mime_type,layout").eq("id", settings.template_id).single();
    if (templateError || !template) return json({ error: "Certificate template unavailable" }, 404);
    const layout = (settings.layout ?? template.layout) as CertificateLayout;
    if (!certificateLayoutValid(layout)) return json({ error: "Adjust and save the certificate name position" }, 400);
    // Fresh, server-authorized result reads. Neither names nor percentages are accepted from the caller.
    const { data: candidates, error: candidateError } = await client.rpc("quiz_certificate_candidates", { p_quiz: quiz.id, p_test: settings.assessment_type }).in("result_id", body.result_ids);
    if (candidateError) return json({ error: candidateError.message }, 403);
    const recipients = body.result_ids.map((id: string) => candidates?.find((r: any) => r.result_id === id));
    if (recipients.some((r: any) => !r || !r.passed || !certificatePasses(Number(r.percentage), Number(quiz.passing_score ?? 70), !!r.completed_at))) return json({ error: "A selected participant no longer meets this quiz's current pass mark. Refresh the recipient list." }, 409);
    const { data: artwork, error: artworkError } = await client.storage.from("quiz-certificate-templates").download(template.storage_path);
    if (artworkError || !artwork || artwork.size > 10 * 1024 * 1024) return json({ error: "Certificate artwork unavailable or too large" }, 400);
    const result = await renderQuizCertificate(artwork, template, layout, recipients, quiz, settings);
    let binary = "";
    for (let i = 0; i < result.length; i += 8192) binary += String.fromCharCode(...result.subarray(i, i + 8192));
    return json({ pdf: btoa(binary), count: recipients.length });
  } catch {
    return json({ error: "Could not generate certificates. Check that the template is a valid, unencrypted single-page PDF, PNG or JPEG, then retry." }, 400);
  }
});