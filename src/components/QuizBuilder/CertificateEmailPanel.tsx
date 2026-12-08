import { useEffect, useState } from "react";
import { Mail, ShieldCheck, UserRoundCheck, Search, RefreshCw, Pencil, Save, X, Trash2, Loader2, ArrowRight, Award } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { certificateEmailReadiness, normalizeCertificateEmail } from "@/lib/quizAssessments/certificateEmail";
import { requestCertificateDelivery, certificateDeliverySummary } from "@/lib/quizAssessments/certificateDelivery";

type Recipient = { result_id: string; participant_name: string; percentage: number; passed: boolean; source: string; email: string | null; email_origin: string };
const labels = { below_threshold: "Below pass mark", missing_email: "Email needed", sender_setup: "Awaiting sender setup", ready: "Ready" };

export default function CertificateEmailPanel({ quizId, assessmentType }: { quizId: string; assessmentType: string }) {
  const [rows, setRows] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const [delivery, setDelivery] = useState<Record<string, string>>({});
  const [retryAt, setRetryAt] = useState(0);
  const sendCertificates = async (ids: string[]) => {
    if (Date.now() < retryAt) { setError("Please wait before retrying the temporarily limited sender."); return; }
    setSending(true); setError(""); setNotice("");
    try {
      const outcomes = await requestCertificateDelivery(quizId, ids);
      setDelivery(previous => ({ ...previous, ...Object.fromEntries(outcomes.map(r => [r.result_id, r.status])) }));
      const limited = outcomes.find(r => r.status === "rate_limited");
      if (limited) setRetryAt(Date.now() + (limited.retry_after_seconds ?? 60) * 1000);
      setNotice(certificateDeliverySummary(outcomes));
    } catch (e) { setError((e as Error).message); } finally { setSending(false); }
  };
  const refresh = async () => {
    const recipients: Recipient[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error: err } = await supabase.rpc("quiz_certificate_email_recipients", { p_quiz: quizId, p_test: assessmentType }).order("participant_name").order("result_id").range(offset, offset + 499);
      if (err) throw err;
      recipients.push(...(data ?? []).map((r) => ({ ...r, percentage: Number(r.percentage) })));
      if (!data || data.length < 500) break;
    }
    return recipients;
  };
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setEditing(null); setPage(0); setNotice(""); setDelivery({});
    void refresh().then((data) => { if (active) setRows(data); }).catch((e) => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [quizId, assessmentType]); // eslint-disable-line react-hooks/exhaustive-deps
  const reload = async () => {
    setLoading(true); setError("");
    try { setRows(await refresh()); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  };
  const saveAddress = async (r: Recipient, remove = false) => {
    setError(""); setNotice("");
    const email = remove ? "" : normalizeCertificateEmail(address);
    if (!remove && (!email || !confirmed)) { setError("Enter a valid email and confirm it belongs to this participant."); return; }
    setSaving(true);
    try {
      const { error: err } = await supabase.rpc("save_quiz_certificate_contact", { p_quiz: quizId, p_result: r.result_id, p_source: r.source, p_email: email ?? "", p_confirmed: !remove && confirmed });
      if (err) throw err;
      setRows(await refresh()); setEditing(null);
      setNotice(remove ? "Certificate-only address removed. Account details are unchanged." : `Certificate address saved for ${r.participant_name}. No account or mailing-list subscription was created.`);
      if (!remove && r.passed) await sendCertificates([r.result_id]);
    } catch (e) { setError((e as Error).message); } finally { setSaving(false); }
  };
  const eligible = rows.filter((r) => r.passed);
  const withEmail = eligible.filter((r) => normalizeCertificateEmail(r.email ?? ""));
  const filtered = rows.filter((r) => `${r.participant_name} ${r.email ?? ""} ${r.source}`.toLowerCase().includes(search.toLowerCase()) && (filter === "all" || (filter === "eligible" && r.passed) || (filter === "missing" && r.passed && !normalizeCertificateEmail(r.email ?? ""))));
  const visible = filtered.slice(page * 50, (page + 1) * 50);
  return <section className="space-y-5 pb-2" aria-label="Certificate email configuration">
    <header className="border-b border-border pb-5">
      <div className="flex items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-health-teal/10 text-health-teal"><Mail className="h-6 w-6" /></div><div><h3 className="text-xl font-semibold text-health-ink">Every achievement, personally addressed</h3><p className="text-sm text-muted-foreground">Certificate delivery · {assessmentType === "post_test" ? "Post-test" : "Pre-test"}</p></div></div>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[{ icon: Award, label: "Passed", value: eligible.length }, { icon: UserRoundCheck, label: "Address available", value: withEmail.length }, { icon: Mail, label: "Email needed", value: eligible.length - withEmail.length }].map(({ icon: Icon, label, value }) => <div key={label} className="min-w-0 border-l-2 border-health-teal pl-3"><Icon className="mb-2 h-4 w-4 text-health-teal" /><p className="text-2xl font-semibold tabular-nums">{loading ? "—" : value}</p><p className="break-words text-xs text-muted-foreground">{label}</p></div>)}
      </div>
    </header>
    <div className="flex flex-wrap items-center gap-2 text-sm"><Badge variant="secondary"><Award className="mr-1 h-3 w-3" />Pass mark met</Badge><ArrowRight className="h-4 w-4 text-muted-foreground" /><Badge variant="outline"><UserRoundCheck className="mr-1 h-3 w-3" />Recipient confirmed</Badge><ArrowRight className="h-4 w-4 text-muted-foreground" /><Badge variant="outline">Automatic certificate delivery</Badge></div>
    <div className="border-l-4 border-health-blue bg-health-blue/5 px-4 py-3"><p className="font-medium text-health-ink">Every new eligible result can trigger its certificate email</p><p className="mt-1 text-sm text-muted-foreground">New in-app completions, Kobo submissions and imported results are checked automatically against the current pass mark, saved template and recipient address. Sending starts only when notify.amehnities.org is verified in More → Emails. Certificates use private seven-day download links, not attachments.</p><p className="mt-2 text-sm text-muted-foreground">Use the button below for existing results or to retry after verification. Repeated requests for the same result do not send duplicate emails. Expired links can be replaced by downloading the certificate and sharing it securely.</p>
      <Button className="mt-3" disabled={loading || saving || sending || !withEmail.length} onClick={() => void sendCertificates(withEmail.map(r => r.result_id))}><Mail className="mr-2 h-4 w-4" />{sending ? "Checking and sending…" : "Send eligible certificates"}</Button>
    </div>
    <p className="flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-health-teal" />Addresses entered here are for this quiz's certificates only. Participants do not need an Amehnities account.</p>
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search certificate email recipients" placeholder="Find a participant or email" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} /></div>
      <Select value={filter} onValueChange={(v) => { setFilter(v); setPage(0); }}><SelectTrigger className="w-40" aria-label="Filter certificate email recipients"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All participants</SelectItem><SelectItem value="eligible">Passed only</SelectItem><SelectItem value="missing">Email needed</SelectItem></SelectContent></Select>
      <Button variant="outline" size="icon" title="Refresh recipients" aria-label="Refresh email recipients" disabled={loading || saving} onClick={() => void reload()}><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /></Button>
    </div>
    <div className="divide-y divide-border border-y border-border">
      {loading ? <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading recipients…</p> : visible.map((r) => {
        const status = certificateEmailReadiness(r.passed, r.email, true);
        const deliveryLabel = delivery[r.result_id] === "sent" ? "Accepted for sending" : delivery[r.result_id] === "recipient_suppressed" ? "Delivery blocked" : delivery[r.result_id] === "domain_not_verified" ? "Awaiting DNS verification" : delivery[r.result_id] === "failed" ? "Send failed" : delivery[r.result_id] === "rate_limited" ? "Wait before retrying" : delivery[r.result_id] === "template_needed" ? "Template needed" : labels[status];
        return <div key={r.result_id} className="space-y-3 py-4">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{r.participant_name}</p><p className="mt-1 text-xs text-muted-foreground">{r.source} · {r.percentage}%</p></div><Badge variant={r.passed ? "secondary" : "outline"} className="max-w-40 whitespace-normal text-right">{deliveryLabel}</Badge></div>
          {editing === r.result_id ? <div className="space-y-3">
            <Input type="email" autoComplete="off" aria-label={`Email address for ${r.participant_name}`} value={address} placeholder="participant@example.org" disabled={saving} onChange={(e) => { setAddress(e.target.value); setConfirmed(false); }} />
            <label className="flex items-start gap-2 text-sm"><Checkbox aria-label={`Confirm certificate address for ${r.participant_name}`} checked={confirmed} disabled={saving} onCheckedChange={(v) => setConfirmed(v === true)} /><span>I confirm this address belongs to {r.participant_name} and is to receive their certificate only.</span></label>
            <div className="flex flex-wrap gap-2"><Button size="sm" disabled={saving || !confirmed || !normalizeCertificateEmail(address)} onClick={() => void saveAddress(r)}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Save address"}</Button><Button size="sm" variant="outline" disabled={saving} onClick={() => setEditing(null)}><X className="mr-2 h-4 w-4" />Cancel</Button>{r.email_origin === "certificate" && <Button size="sm" variant="outline" disabled={saving} onClick={() => void saveAddress(r, true)}><Trash2 className="mr-2 h-4 w-4" />Remove saved address</Button>}</div>
          </div> : <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="break-all text-sm">{r.email || "No email address"}</p>{r.email && <p className="mt-1 text-xs text-muted-foreground">{r.email_origin === "account" ? "From Amehnities account" : "Certificate-only address"}</p>}</div><Button variant="outline" size="sm" disabled={saving} aria-label={`Edit certificate email for ${r.participant_name}`} onClick={() => { setEditing(r.result_id); setAddress(r.email ?? ""); setConfirmed(false); setError(""); }}><Pencil className="mr-2 h-4 w-4" />{r.email ? "Edit" : "Add email"}</Button></div>}
        </div>;
      })}
      {!loading && !visible.length && <p className="py-8 text-center text-sm text-muted-foreground">No participants match this view.</p>}
    </div>
    {filtered.length > 50 && <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{page * 50 + 1}–{Math.min((page + 1) * 50, filtered.length)} of {filtered.length}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0 || saving} onClick={() => setPage((p) => p - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * 50 >= filtered.length || saving} onClick={() => setPage((p) => p + 1)}>Next</Button></div></div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm text-health-teal">{notice}</p>}
  </section>;
}