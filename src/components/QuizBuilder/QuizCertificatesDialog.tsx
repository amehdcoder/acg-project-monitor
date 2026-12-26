import { useEffect, useRef, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Award, Upload, Save, Download, Loader2, RefreshCw, Search, ImagePlus, Mail } from "lucide-react";
import CertificateEmailPanel from "./CertificateEmailPanel";
import { certificateArtwork, certificatePreview } from "@/lib/quizAssessments/certificateArtwork";
import { certificateLayoutValid, defaultCertificateLayout, type CertificateLayout } from "../../../supabase/functions/_shared/quizCertificates";

type Template = { id: string; name: string; storage_path: string; mime_type: string; layout: Json };
type Recipient = { result_id: string; participant_name: string; percentage: number; passed: boolean; source: string; completed_at: string };
const bucket = "quiz-certificate-templates";
const filename = (name: string) => name.replace(/[^a-z0-9 -]/gi, "").trim().slice(0, 80) || "Quiz";

export default function QuizCertificatesDialog({ quizId, quizTitle, open, onClose }: { quizId: string; quizTitle: string; open: boolean; onClose: () => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [artwork, setArtwork] = useState("");
  const [preview, setPreview] = useState("");
  const [layout, setLayout] = useState<CertificateLayout>(defaultCertificateLayout);
  const [test, setTest] = useState("post_test");
  const [passMark, setPassMark] = useState(70);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<"artwork" | "email">("artwork");
  const [download, setDownload] = useState<{ url: string; name: string } | null>(null);
  const artworkVersion = useRef(0);
  const loadedTest = useRef<string | null>(null);
  const visible = recipients.filter((r) => `${r.participant_name} ${r.source}`.toLowerCase().includes(search.toLowerCase()));
  const eligible = recipients.filter((r) => r.passed);
  const previewName = recipients.find((r) => selected.has(r.result_id))?.participant_name ?? "Amina Yusuf";
  const run = async (action: () => Promise<void>) => { setBusy("Working…"); setError(""); setNotice(""); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : String((e as { message?: string | undefined })?.message ?? e)); } finally { setBusy(""); } };
  const refreshRecipients = async (type: string) => {
    const { data: quiz, error: quizError } = await supabase.from("quizzes").select("passing_score").eq("id", quizId).single();
    if (quizError) throw quizError;
    const rows: Recipient[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error: err } = await supabase.rpc("quiz_certificate_candidates", { p_quiz: quizId, p_test: type }).order("participant_name").order("result_id").range(offset, offset + 499);
      if (err) throw err;
      rows.push(...(data ?? []).map((r) => ({ ...r, percentage: Number(r.percentage) })));
      if (!data || data.length < 500) break;
    }
    setRecipients(rows); setSelected(new Set(rows.filter((r) => r.passed).map((r) => r.result_id)));
    setPassMark(Number(quiz?.passing_score ?? 70));
  };
  const loadArtwork = async (template: Template) => {
    const version = ++artworkVersion.current;
    const { data, error: err } = await supabase.storage.from(bucket).download(template.storage_path);
    if (err || !data) throw err ?? new Error("Artwork unavailable.");
    const image = await certificateArtwork(data, template.mime_type);
    if (version === artworkVersion.current) setArtwork(image);
  };
  useEffect(() => {
    if (!open) return;
    setFile(null); setArtwork(""); setPreview(""); setSearch(""); setDirty(false); setTemplateId(""); setView("artwork"); loadedTest.current = null;
    void run(async () => {
      const [{ data: library, error: libraryError }, { data: saved, error: savedError }] = await Promise.all([
        supabase.from("quiz_certificate_templates").select("id,name,storage_path,mime_type,layout").order("created_at", { ascending: false }),
        supabase.from("quiz_certificate_settings").select("template_id,assessment_type,layout").eq("quiz_id", quizId).maybeSingle(),
      ]);
      if (libraryError || savedError) throw libraryError ?? savedError;
      setTemplates(library ?? []);
      const type = saved?.assessment_type ?? "post_test"; loadedTest.current = type; setTest(type);
      await refreshRecipients(type);
      const template = library?.find((t) => t.id === saved?.template_id);
      if (template) { setTemplateId(template.id); setTemplateName(template.name); setLayout((saved?.layout ?? template.layout) as unknown as CertificateLayout); await loadArtwork(template); }
      else setLayout(defaultCertificateLayout);
    });
    return () => { artworkVersion.current += 1; };
  }, [open, quizId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || loadedTest.current === test || !loadedTest.current) return;
    loadedTest.current = test;
    void run(() => refreshRecipients(test));
  }, [test, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!artwork) return;
    let active = true;
    const timer = setTimeout(() => { void certificatePreview(artwork, previewName, layout).then((value) => { if (active) setPreview(value); }).catch((e) => { if (active) setError(e.message); }); }, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [artwork, previewName, layout]);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);
  const changeLayout = (patch: Partial<CertificateLayout>) => {
    setLayout((previous) => { const next = { ...previous, ...patch }; next.x = Math.max(next.width / 2, Math.min(100 - next.width / 2, next.x)); return next; }); setDirty(true);
  };
  const upload = (chosen?: File) => { if (!chosen) return; void run(async () => { const image = await certificateArtwork(chosen, chosen.type); artworkVersion.current += 1; setFile(chosen); setTemplateId(""); setTemplateName(chosen.name.replace(/\.[^.]+$/, "")); setArtwork(image); setLayout(defaultCertificateLayout); setDirty(true); }); };
  const save = () => run(async () => {
    if (!certificateLayoutValid(layout)) throw new Error("Keep the recipient-name area inside the certificate.");
    let id = templateId;
    if (file) {
      if (!templateName.trim()) throw new Error("Name this certificate template.");
      const { data: auth } = await supabase.auth.getUser(); if (!auth.user) throw new Error("Sign in to save a certificate.");
      id = crypto.randomUUID(); const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
      const path = `${auth.user.id}/${id}.${ext}`;
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false }); if (uploadError) throw uploadError;
      const { data: saved, error: saveError } = await supabase.from("quiz_certificate_templates").insert({ id, name: templateName.trim(), storage_path: path, mime_type: file.type, layout: layout as unknown as NonNullable<Json>, created_by: auth.user.id }).select("id,name,storage_path,mime_type,layout").single();
      if (saveError || !saved) { await supabase.storage.from(bucket).remove([path]); throw saveError ?? new Error("Template not saved."); }
      setTemplates((previous) => [saved, ...previous]); setTemplateId(id); setFile(null);
    }
    if (!id) throw new Error("Upload or select a certificate template.");
    const { error: err } = await supabase.from("quiz_certificate_settings").upsert({ quiz_id: quizId, template_id: id, assessment_type: test, layout: layout as unknown as Json, updated_at: new Date().toISOString() }).select("quiz_id").single();
    if (err) throw err; setDirty(false); setNotice("Certificate saved for this quiz. The template is available for other quizzes.");
  });
  const generate = () => run(async () => {
    const ids = [...selected]; if (!ids.length) throw new Error("Select eligible recipients.");
    const zip = new JSZip(); let single: Blob | null = null;
    for (let offset = 0; offset < ids.length; offset += 20) {
      setBusy(`Generating ${Math.min(offset + 20, ids.length)} of ${ids.length}…`);
      const { data, error: err } = await supabase.functions.invoke("quiz-certificates", { body: { quiz_id: quizId, result_ids: ids.slice(offset, offset + 20) } });
      if (err) { let message = err.message; if (err instanceof FunctionsHttpError) { const detail = await err.context.json().catch(() => null); message = detail?.error ?? message; } throw new Error(message); }
      if (data?.error || !data?.pdf) throw new Error(data?.error ?? "Certificates were not generated.");
      const blob = new Blob([Uint8Array.from(atob(data.pdf), (c) => c.charCodeAt(0))], { type: "application/pdf" });
      single = blob; zip.file(`Certificates-${Math.floor(offset / 20) + 1}.pdf`, blob);
    }
    const isZip = ids.length > 20;
    const blob = isZip ? await zip.generateAsync({ type: "blob" }) : single;
    if (!blob) throw new Error("No certificates generated.");
    setDownload({ url: URL.createObjectURL(blob), name: `${filename(quizTitle)}-certificates.${isZip ? "zip" : "pdf"}` });
    setNotice(`${ids.length} certificates ready to download.`);
  });
  return <Dialog open={open} onOpenChange={(value) => { if (!value && !busy) onClose(); }}>
    <DialogContent className="flex max-h-[94dvh] max-w-6xl flex-col overflow-hidden p-4 sm:p-6">
      <DialogHeader><DialogTitle className="flex items-center gap-2 text-health-ink"><Award className="h-6 w-6 text-health-teal" /> Certificates</DialogTitle><DialogDescription>{quizTitle}</DialogDescription></DialogHeader>
      <nav className="flex gap-2 border-b border-border pb-3" aria-label="Certificate views"><Button variant={view === "artwork" ? "secondary" : "ghost"} aria-pressed={view === "artwork"} onClick={() => setView("artwork")}><Award className="mr-2 h-4 w-4" />Certificate studio</Button><Button variant={view === "email" ? "secondary" : "ghost"} aria-pressed={view === "email"} onClick={() => setView("email")}><Mail className="mr-2 h-4 w-4" />Email recipients</Button></nav>
      <div className="min-h-0 overflow-y-auto space-y-6">
        {view === "email" ? <CertificateEmailPanel quizId={quizId} assessmentType={test} /> : <>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="min-w-0 space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Certificate preview</h3><Badge variant="outline">{eligible.length ? previewName : "Sample name"}</Badge></div>
            {artwork ? <div className="relative overflow-hidden rounded-md border border-border" onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); changeLayout({ x: 100 * (event.clientX - rect.left) / rect.width, y: Math.max(5, Math.min(95, 100 * (event.clientY - rect.top) / rect.height)) }); }}>
              <img src={preview || artwork} alt="Certificate recipient placement preview" className="block h-auto w-full" />
              <div className="pointer-events-none absolute border border-dashed border-primary" style={{ left: `${layout.x - layout.width / 2}%`, width: `${layout.width}%`, top: `${layout.y}%`, height: "10%", transform: "translateY(-50%)" }} />
            </div> : <label className="flex min-h-64 cursor-pointer flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed border-border bg-muted/30"><ImagePlus className="h-10 w-10 text-health-teal" /><span className="font-semibold">Upload certificate artwork</span><span className="text-xs text-muted-foreground">Single-page PDF, PNG or JPEG · up to 10 MB</span><Input type="file" accept="application/pdf,image/png,image/jpeg" aria-label="Certificate template file" className="max-w-64" disabled={!!busy} onChange={(e) => upload(e.target.files?.[0])} /></label>}
          </section>
          <section className="space-y-4">
            <div className="space-y-2"><Label>Reusable template</Label><Select value={templateId || "new"} disabled={!!busy} onValueChange={(id) => { if (id === "new") return; const t = templates.find((item) => item.id === id); if (t) void run(async () => { setFile(null); setTemplateId(id); setTemplateName(t.name); setLayout(t.layout as unknown as CertificateLayout); setDirty(true); await loadArtwork(t); }); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="new">New template</SelectItem>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></div>
            {artwork && <div className="space-y-2"><Label className="flex items-center gap-2"><Upload className="h-4 w-4" /> Replace artwork</Label><Input type="file" accept="application/pdf,image/png,image/jpeg" aria-label="Replace certificate template" disabled={!!busy} onChange={(e) => upload(e.target.files?.[0])} /></div>}
            {file && <div className="space-y-2"><Label htmlFor="certificate-name">Template name</Label><Input id="certificate-name" value={templateName} onChange={(e) => setTemplateName(e.target.value)} /></div>}
            <div className="space-y-2"><Label>Qualifying test</Label><Select value={test} disabled={!!busy} onValueChange={(value) => { setTest(value); setDirty(true); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="post_test">Post-test</SelectItem><SelectItem value="pre_test">Pre-test</SelectItem></SelectContent></Select></div>
            {artwork && <><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label>Typeface</Label><Select value={layout.font} onValueChange={(font) => changeLayout({ font: font as CertificateLayout["font"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="serif">Noto Serif</SelectItem><SelectItem value="sans">Noto Sans</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>Name ink</Label><Select value={layout.ink} onValueChange={(ink) => changeLayout({ ink: ink as CertificateLayout["ink"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ink">Charcoal</SelectItem><SelectItem value="blue">Blue</SelectItem><SelectItem value="green">Green</SelectItem></SelectContent></Select></div></div>
              {([{ key: "x", label: "Horizontal position", min: layout.width / 2, max: 100 - layout.width / 2 }, { key: "y", label: "Vertical position", min: 5, max: 95 }, { key: "width", label: "Name area width", min: 10, max: 100 }, { key: "fontSize", label: "Name size", min: 8, max: 72 }] as const).map((control) => <div key={control.key} className="space-y-2"><div className="flex items-center justify-between gap-2 text-sm"><Label htmlFor={`certificate-${control.key}`}>{control.label}</Label><div className="flex items-center gap-1"><Input id={`certificate-${control.key}`} type="number" className="h-8 w-16" min={control.min} max={control.max} value={Math.round(layout[control.key])} disabled={!!busy} onChange={(e) => changeLayout({ [control.key]: Math.max(control.min, Math.min(control.max, Number(e.target.value))) })} /><span>{control.key === "fontSize" ? "pt" : "%"}</span></div></div><Slider aria-label={control.label} min={control.min} max={control.max} step={1} value={[layout[control.key]]} onValueChange={([value]) => changeLayout({ [control.key]: value })} disabled={!!busy} /></div>)}
            </>}
            <Button onClick={() => void save()} disabled={!!busy || !artwork || (!file && !templateId)} className="w-full gap-2"><Save className="h-4 w-4" />Save template for quiz</Button>
          </section>
        </div>
        <section className="border-t border-border pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">Certificate recipients</h3><p className="text-sm text-muted-foreground">{eligible.length} eligible · minimum {passMark}% · latest completed {test === "post_test" ? "post-test" : "pre-test"}</p></div><Button variant="outline" size="sm" disabled={!!busy} onClick={() => void run(() => refreshRecipients(test))}><RefreshCw className="mr-2 h-4 w-4" /> Refresh results</Button></div>
          <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><Checkbox aria-label="Select eligible recipients" checked={visible.filter((r) => r.passed).length > 0 && visible.filter((r) => r.passed).every((r) => selected.has(r.result_id))} onCheckedChange={(on) => setSelected((previous) => { const next = new Set(previous); for (const r of visible.filter((r) => r.passed)) { if (on) next.add(r.result_id); else next.delete(r.result_id); } return next; })} /> Select eligible</label><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search participants" /></div></div>
          <div className="max-h-60 overflow-y-auto divide-y divide-border border-y border-border">{visible.map((r) => <label key={r.result_id} className="flex items-center gap-3 py-3"><Checkbox aria-label={`Certificate for ${r.participant_name}`} disabled={!r.passed || !!busy} checked={selected.has(r.result_id)} onCheckedChange={(on) => setSelected((previous) => { const next = new Set(previous); if (on) next.add(r.result_id); else next.delete(r.result_id); return next; })} /><div className="min-w-0 flex-1"><p className="break-words font-medium">{r.participant_name}</p><p className="text-xs text-muted-foreground">{r.source} · {new Date(r.completed_at).toLocaleDateString()}</p></div><span className="text-sm">{r.percentage}%</span><Badge variant={r.passed ? "secondary" : "outline"}>{r.passed ? "Eligible" : "Below pass mark"}</Badge></label>)}{!visible.length && <p className="py-6 text-center text-sm text-muted-foreground">No completed participants found.</p>}</div>
        </section>
        </>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm text-health-teal">{notice}</p>}
      {view === "artwork" && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"><span className="text-sm text-muted-foreground">{dirty ? "Unsaved template changes" : `${selected.size} recipients selected`}</span><div className="flex flex-wrap gap-2">{download && <Button asChild variant="outline"><a href={download.url} download={download.name}><Download className="mr-2 h-4 w-4" />Download certificates</a></Button>}<Button onClick={() => void generate()} disabled={!!busy || dirty || !templateId || !selected.size} className="gap-2">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}{busy || "Generate certificates"}</Button></div></div>}
    </DialogContent>
  </Dialog>;
}