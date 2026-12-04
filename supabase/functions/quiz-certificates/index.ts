import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { PDFDocument, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";
import { certificateLayoutValid, certificatePasses, fitCertificateName, type CertificateLayout } from "../_shared/quizCertificates.ts";
import { serifFontBase64, sansFontBase64 } from "./fonts.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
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
    const input = new Uint8Array(await artwork.arrayBuffer());
    const output = await PDFDocument.create();
    output.registerFontkit(fontkit);
    const font = await output.embedFont(bytes(layout.font === "serif" ? serifFontBase64 : sansFontBase64), { subset: true });
    const source = template.mime_type === "application/pdf" ? await PDFDocument.load(input) : null;
    if (source && source.getPageCount() !== 1) return json({ error: "Upload a single-page certificate PDF" }, 400);
    const image = source ? null : template.mime_type === "image/png" ? await output.embedPng(input) : template.mime_type === "image/jpeg" ? await output.embedJpg(input) : null;
    if (!source && !image) return json({ error: "Upload a PDF, PNG or JPEG template" }, 400);
    const colors = { ink: rgb(0.08, 0.13, 0.18), blue: rgb(0.06, 0.28, 0.5), green: rgb(0.02, 0.36, 0.3) };
    for (const recipient of recipients) {
      const name = String(recipient.participant_name).trim().normalize("NFC");
      if (name.length > 250 || [...name].some((c) => !font.getCharacterSet().includes(c.codePointAt(0) ?? 0))) return json({ error: "A recipient name contains characters unsupported by this font. Review the name or use another template font." }, 400);
      const page = source ? (await output.copyPages(source, [0]))[0] : output.addPage([842, 842 * (image?.height ?? 595) / (image?.width ?? 842)]);
      if (source) output.addPage(page);
      else if (image) page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
      const width = page.getWidth(), height = page.getHeight();
      const size = fitCertificateName(name, layout.fontSize * width / 842, width * layout.width / 100, (text, s) => font.widthOfTextAtSize(text, s));
      page.drawText(name, { x: width * layout.x / 100 - font.widthOfTextAtSize(name, size) / 2, y: height * (1 - layout.y / 100) - font.heightAtSize(size, { descender: false }) / 2, size, font, color: colors[layout.ink] });
    }
    output.setTitle(`${quiz.title} — Certificates`);
    output.setSubject(`Awarded for ${settings.assessment_type}; minimum ${quiz.passing_score ?? 70}%`);
    const result = await output.save();
    let binary = "";
    for (let i = 0; i < result.length; i += 8192) binary += String.fromCharCode(...result.subarray(i, i + 8192));
    return json({ pdf: btoa(binary), count: recipients.length });
  } catch {
    return json({ error: "Could not generate certificates. Check that the template is a valid, unencrypted single-page PDF, PNG or JPEG, then retry." }, 400);
  }
});