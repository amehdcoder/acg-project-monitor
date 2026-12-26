import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, CloudOff, Eye, Glasses, ImagePlus, Loader2, Paperclip,
  Pencil, ScanEye, Scissors, Sparkles, Stethoscope, AlertTriangle, ShieldCheck, Accessibility, Trash2, Users, X,
  ClipboardSignature, Camera, Upload, Hospital, Tent,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import hero from "@/assets/eye-report/hero.jpg";
import {
  AGE_BANDS, REFER_IN, REFER_OUT, combineArms, LENS_TYPES, SURGERY_ITEMS, SCREEN_ITEMS, ageTotal, type AgeMF, sumMF, wgAgeIssues, wgPwdByAge, emptyCsom, emptySummary, normAttachments, normCsom, normSummary, pct, t, totals,
  validateReport, vaTotal, wgVsSummaryIssues,
  type EyeAttachment, type EyeCsom, type EyePatientRow, type EyeReportRow, type EyeSummary, type MF, type VaBand,
} from "@/lib/eyeReport/definition";
import { loadReports, saveDevicePatients, saveDeviceReport, savePatients, saveReportWithPatients } from "@/lib/eyeReport/store";
import { clearEyeDraft, loadEyeDraft, restoredPatients, saveEyeDraft } from "@/lib/eyeReport/drafts";
import { queueOrUploadMedia } from "@/lib/offlineMedia";
import { facilityEntryDefaults, localReportDate } from "@/lib/eyeReport/entryDefaults";
import { similarFacilityName } from "@/lib/eyeReport/definition";
import { GeoCombobox } from "@/components/ProgrammeModule/GeoCascadeFields";
import { getAllStates, getLGAsForState } from "@/lib/nigeriaAdminData";
import { fileToDataUrl, MEDIA_BUCKET } from "@/lib/programmeModule/media";
import { buildWgRecord, readWgResult, type WgResult } from "@/lib/programmeModule/washingtonGroup";
import WgPatientWizard, { emptyWgPatient, type WgPatientDraft } from "./WgPatientWizard";
import ScrollRail from "@/components/ProgrammeModule/ScrollRail";
import EyeGpsCapture from "./EyeGpsCapture";
import { useEyeGpsCapture } from "./useEyeGpsCapture";
import { EYE_GPS_REQUIRED_MESSAGE, eyeGpsRequired, normEyeGps, type EyeGps } from "@/lib/eyeReport/gps";
import SourcePhotoPreview from './SourcePhotoPreview';

export interface EyeFacility { id: string; name: string; state?: string | null | undefined; lga?: string | null | undefined }
type Mode = { kind: "user"; userId: string } | { kind: "device"; deviceId: string; label: string };
interface Props {
  projectId: string; projectName?: string | undefined; facilities: EyeFacility[]; mode: Mode;
  existing?: EyeReportRow | null | undefined; existingPatients?: EyePatientRow[] | undefined;
  /** WG-SS-only mode: screen patients without the daily summary / CSOM. */
  wgOnly?: boolean | undefined;
  otherReports?: EyeReportRow[] | undefined; onClose: () => void; onSaved?: (() => void) | undefined;
}

const today = localReportDate;
const STEPS = [
  { key: "who", label: "Facility & date", icon: Building2, tone: "bg-eye-blue" },
  { key: "patients", label: "Patients · WG-SS", icon: Accessibility, tone: "bg-eye-violet" },
  { key: "consult", label: "Consultations", icon: Stethoscope, tone: "bg-eye-blue" },
  { key: "screening", label: "Screening", icon: ScanEye, tone: "bg-eye-blue" },
  { key: "surgery", label: "Surgeries", icon: Scissors, tone: "bg-eye-teal" },
  { key: "refraction", label: "Refraction & glasses", icon: Glasses, tone: "bg-eye-violet" },
  { key: "referrals", label: "Referrals in / out", icon: ArrowRight, tone: "bg-eye-orange" },
  { key: "csom", label: "CSOM episode", icon: ScanEye, tone: "bg-eye-teal" },
  { key: "docs", label: "Source documents", icon: Paperclip, tone: "bg-eye-orange" },
  { key: "review", label: "Review & sign-off", icon: ClipboardSignature, tone: "bg-eye-orange" },
] as const;
const WG_ONLY_STEPS = ["who", "patients", "review"] as const;

function NumberCell({ value, onChange, label, invalid }: { value: number; onChange: (v: number) => void; label: string; invalid?: boolean | undefined }) {
  return (
    <Input
      inputMode="numeric" aria-label={label} value={value === 0 ? "" : String(value)} placeholder="0"
      onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 5); onChange(d ? Number(d) : 0); }}
      className={`h-12 text-center text-lg font-semibold tabular-nums ${invalid ? "border-destructive ring-1 ring-destructive" : ""}`}
    />
  );
}

function MFRow({ label, icon: Icon, value, onChange, invalid, tone = "text-eye-blue" }: { label: string; icon?: any; value: MF; onChange: (v: MF) => void; invalid?: boolean | undefined; tone?: string | undefined }) {
  return (
    <div className="grid grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] items-center gap-2 rounded-2xl border bg-card p-3 shadow-xs">
      <div className="flex min-w-0 items-center gap-2">{Icon && <Icon className={`h-4 w-4 shrink-0 ${tone}`} />}<span className="text-sm font-semibold leading-tight">{label}</span></div>
      <NumberCell label={`${label} male`} value={value.m} invalid={invalid} onChange={(m) => onChange({ ...value, m })} />
      <NumberCell label={`${label} female`} value={value.f} invalid={invalid} onChange={(f) => onChange({ ...value, f })} />
      <span className="min-w-12 rounded-xl bg-eye-gold/20 px-2 py-3 text-center text-base font-bold tabular-nums text-eye-ink">{t(value)}</span>
    </div>
  );
}
const MFHead = () => (
  <div className="grid grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] gap-2 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
    <span /><span className="text-center">Male</span><span className="text-center">Female</span><span className="min-w-12 text-center">Total</span>
  </div>
);

function VaTable({ title, colA, colB, a, b, onA, onB, ceiling }: { title: string; colA: string; colB: string; a: VaBand; b: VaBand; onA: (v: VaBand) => void; onB: (v: VaBand) => void; ceiling: number }) {
  const rows = [["good", "Good (6/6 – 6/12)", "bg-status-success/10"], ["borderline", "Borderline (6/18 – 6/60)", "bg-eye-gold/15"], ["poor", "Poor (< 6/60)", "bg-eye-rose/10"]] as const;
  const ta = vaTotal(a), tb = vaTotal(b);
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="flex items-center justify-between bg-eye-teal px-4 py-2.5 text-primary-foreground"><span className="text-sm font-bold">{title}</span><span className="text-xs opacity-80">of {ceiling} surgeries</span></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead><tr className="bg-eye-sky text-[11px] uppercase tracking-wider text-eye-deep"><th className="p-2 text-left">Outcome</th><th className="p-2" colSpan={2}>{colA}</th><th className="p-2" colSpan={2}>{colB}</th></tr></thead>
          <tbody>
            {rows.map(([k, label, bg]) => (
              <tr key={k} className={bg}>
                <td className="p-2 font-semibold">{label}</td>
                <td className="w-20 p-1.5"><NumberCell label={`${title} ${colA} ${k}`} value={a[k]} onChange={(v) => onA({ ...a, [k]: v })} /></td>
                <td className="w-16 p-1 text-center text-xs font-bold text-eye-teal">{pct(a[k], ta)}%</td>
                <td className="w-20 p-1.5"><NumberCell label={`${title} ${colB} ${k}`} value={b[k]} onChange={(v) => onB({ ...b, [k]: v })} /></td>
                <td className="w-16 p-1 text-center text-xs font-bold text-eye-teal">{pct(b[k], tb)}%</td>
              </tr>
            ))}
            <tr className="bg-eye-deep font-bold text-primary-foreground"><td className="p-2">Total</td><td className="p-2 text-center">{ta}</td><td className="p-2 text-center">{ta ? "100%" : "–"}</td><td className="p-2 text-center">{tb}</td><td className="p-2 text-center">{tb ? "100%" : "–"}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** One item broken down by age band, each band split by sex (0–14 = boys/girls). */
function AgeMFBlock({ label, icon: Icon, tone = "text-eye-blue", value, onChange, invalid, children }: { label: string; icon?: any; tone?: string | undefined; value: AgeMF; onChange: (v: AgeMF) => void; invalid?: boolean | undefined; children?: React.ReactNode | undefined }) {
  const tot = ageTotal(value);
  return (
    <div className={`overflow-hidden rounded-2xl border bg-card shadow-xs ${invalid ? "border-destructive" : ""}`}>
      <div className="flex items-center justify-between gap-2 border-b bg-eye-sky/60 px-3 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-sm font-bold">{Icon && <Icon className={`h-4 w-4 shrink-0 ${tone}`} />}<span className="leading-tight">{label}</span></span>
        <span className="shrink-0 rounded-full bg-eye-gold/25 px-2.5 py-1 text-xs font-bold tabular-nums text-eye-ink">M {tot.m} · F {tot.f} · {t(tot)}</span>
      </div>
      <div className="space-y-1.5 p-2.5">
        {AGE_BANDS.map((b) => {
          const kid = b.key === "a0_14";
          return (
            <div key={b.key} className="grid grid-cols-[4.6rem_1fr_1fr_2.6rem] items-center gap-1.5 sm:grid-cols-[6rem_1fr_1fr_3rem] sm:gap-2">
              <span className="text-xs font-semibold leading-tight text-muted-foreground">{b.label}</span>
              <div><span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wide text-eye-blue">{kid ? "Boys" : "Male"}</span>
                <NumberCell label={`${label} ${b.label} ${kid ? "boys" : "male"}`} value={value[b.key].m} invalid={invalid} onChange={(m) => onChange({ ...value, [b.key]: { ...value[b.key], m } })} /></div>
              <div><span className="mb-0.5 block text-center text-[10px] font-bold uppercase tracking-wide text-eye-rose">{kid ? "Girls" : "Female"}</span>
                <NumberCell label={`${label} ${b.label} ${kid ? "girls" : "female"}`} value={value[b.key].f} invalid={invalid} onChange={(f) => onChange({ ...value, [b.key]: { ...value[b.key], f } })} /></div>
              <span className="self-end rounded-lg bg-muted py-3 text-center text-sm font-bold tabular-nums">{t(value[b.key])}</span>
            </div>
          );
        })}
        {children}
      </div>
    </div>
  );
}

interface PatientEntry { id?: string | undefined; draft: WgPatientDraft; record: WgResult; /** Id of the standalone screening row this entry was pre-filled from (deleted on save). */ srcId?: string | undefined }

export default function EyeDailyReportForm({ projectId, projectName, facilities, mode, existing, existingPatients = [], wgOnly = false, otherReports = [], onClose, onSaved }: Props) {
  const draftKey = `eye-report-draft:${projectId}:${mode.kind === "user" ? mode.userId : mode.deviceId}${wgOnly ? ":wg" : ""}`;
  const initial = useMemo(() => {
    if (existing) return { facilityId: existing.facility_id ?? "", facility: existing.facility_name, state: existing.state ?? "", lga: existing.lga ?? "", date: existing.report_date, summary: normSummary(existing.summary), csom: normCsom(existing.csom), notes: existing.notes ?? "", prepared: existing.prepared_by ?? "", confirmed: existing.confirmed_by ?? "", attachments: normAttachments(existing.attachments), gps: normEyeGps(existing.gps) };
    try { const d = JSON.parse(localStorage.getItem(draftKey) || "null"); if (d) return { ...d, summary: normSummary(d.summary), csom: normCsom(d.csom), attachments: normAttachments(d.attachments), gps: normEyeGps(d.gps) }; } catch { /* ignore */ }
    const only = facilities.length === 1 ? facilities[0] : null;
    return { facilityId: only?.id ?? "", facility: only?.name ?? "", state: only?.state ?? "", lga: only?.lga ?? "", date: today(), summary: emptySummary(), csom: null as EyeCsom | null, notes: "", prepared: mode.kind === "device" ? mode.label : "", confirmed: "", attachments: [] as EyeAttachment[], gps: null as EyeGps | null };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [f, setF] = useState(initial);
  const [patients, setPatients] = useState<PatientEntry[]>(() =>
    existingPatients.map((p) => {
      const record = readWgResult(p.wg_ss) ?? buildWgRecord({});
      return { id: p.id, draft: { patient_label: p.patient_label, sex: (p.sex as "m" | "f") ?? "", age_band: p.age_band ?? "", answers: record.answers }, record };
    }));
  const [wizard, setWizard] = useState<{ open: boolean; index: number | null }>({ open: false, index: null });
  const [step, setStep] = useState(0);
  const [ack, setAck] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); addEventListener("online", a); addEventListener("offline", b); return () => { removeEventListener("online", a); removeEventListener("offline", b); }; }, []);
  const [draftReady, setDraftReady] = useState(!!existing);
  const submissionId = useRef(existing?.id ?? crypto.randomUUID());
  const draftWrites = useRef(Promise.resolve());
  useEffect(() => {
    if (existing) return;
    let live = true;
    void loadEyeDraft<typeof initial & { patients?: PatientEntry[] | undefined; submissionId?: string | undefined }>(draftKey).then((saved) => {
      if (!live) return;
      const draft = saved ?? initial;
      if (saved) setF((previous: typeof initial) => ({ ...saved, summary: normSummary(saved.summary), csom: normCsom(saved.csom), attachments: normAttachments(saved.attachments), gps: normEyeGps(saved.gps) ?? previous.gps }));
      setPatients(restoredPatients(draft, [], false));
      if (saved?.submissionId) submissionId.current = saved.submissionId;
      setDraftReady(true);
    });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (existing || !draftReady) return;
    draftWrites.current = draftWrites.current.then(() => saveEyeDraft(draftKey, { ...f, patients, submissionId: submissionId.current })).catch(() => { toast.error("Could not keep this draft on your device. Please check available storage."); });
  }, [f, patients, existing, draftKey, draftReady]);

  // The capture lives here, not in the step that shows it, so a fix arriving after the reporter moves on is kept.
  const gpsCapture = useEyeGpsCapture((gps) => setF((previous: typeof initial) => ({ ...previous, gps })));
  const autoGps = useRef(false);
  useEffect(() => {
    // Start on opening a new report when this device has already allowed location; otherwise wait for the tap.
    if (existing || wgOnly || !draftReady || autoGps.current) return;
    autoGps.current = true;
    if (normEyeGps(f.gps)) return;
    let live = true;
    void navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((status) => { if (live && status.state === "granted") gpsCapture.capture(); }).catch(() => undefined);
    return () => { live = false; };
  }, [draftReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectFacility = (facility: EyeFacility) => {
    const defaults = facilityEntryDefaults(!!existing, f.date, patients);
    setF((previous: typeof initial) => ({
      ...previous, facilityId: facility.id, facility: facility.name,
      state: facility.state ?? "", lga: facility.lga ?? "", date: defaults.date,
      summary: existing ? previous.summary : { ...previous.summary, pwd: { m: 0, f: 0 }, pwdAge: emptySummary().pwdAge },
    }));
    setPatients(defaults.patients);
    setWizard({ open: false, index: null });
    setAck(false);
  };

  const S = f.summary; const T = totals(S);
  const cataract = t(S.surgery.cataract);
  // CSOM is a general episode: it keeps its own surgeries count (the denominator).
  const csomUsed = !!f.csom && (f.csom.surgeries + f.csom.biometry + f.csom.iol + vaTotal(f.csom.discharge.presenting) + vaTotal(f.csom.discharge.pinhole) + vaTotal(f.csom.followup.presenting) + vaTotal(f.csom.followup.bcva)) > 0;
  const csomOut = csomUsed ? f.csom : null;

  const setS = (fn: (s: EyeSummary) => void) => setF((p: any) => { const s = structuredClone(p.summary); fn(s); return { ...p, summary: s }; });
  // Facility vs outreach: arm-able steps edit the active arm; totals recombine.
  const [arm, setArm] = useState<"facility" | "outreach">("facility");
  const split = S.split;
  const A: EyeSummary = split ? split[arm] : S;
  const setA = (fn: (s: EyeSummary) => void) => setF((p: any) => {
    const cur: EyeSummary = p.summary;
    if (!cur.split) { const s = structuredClone(cur); fn(s); return { ...p, summary: s }; }
    const arms = structuredClone(cur.split); fn(arms[arm]);
    return { ...p, summary: combineArms(arms.facility, arms.outreach, cur) };
  });
  const setAge = (path: string, v: AgeMF) => setA((s) => { s.ages[path] = v; const [g, k] = path.split("."); (s as any)[g!][k!] = ageTotal(v); });
  const toggleOutreach = (on: boolean) => {
    if (on) { setF((p: any) => { const { split: _x, ...fac } = p.summary; return { ...p, summary: combineArms(fac as EyeSummary, emptySummary(), p.summary) }; }); setArm("outreach"); return; }
    if (split && armTotals(split.outreach) > 0 && !confirm("Remove all outreach figures recorded for this day?")) return;
    setF((p: any) => { const fac = p.summary.split?.facility ?? p.summary; return { ...p, summary: { ...fac, pwdAge: p.summary.pwdAge, pwd: p.summary.pwd, split: undefined } }; });
    setArm("facility");
  };
  const armTotals = (x: EyeSummary) => { const tt = totals(x); return t(tt.consulted) + SCREEN_ITEMS.reduce((a, i) => a + t(x.screen[i.key]), 0) + t(tt.surgeries) + t(tt.glasses); };
  const ArmSwitch = () => (
    <div className="overflow-hidden rounded-3xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-eye-blue/10 via-eye-teal/10 to-eye-orange/10 px-4 py-3">
        <p className="text-sm font-bold text-eye-deep">Where were these services delivered?</p>
        <label className="flex items-center gap-2 text-xs font-semibold">
          <Checkbox checked={!!split} onCheckedChange={(v) => toggleOutreach(!!v)} /> Community outreach also held today
        </label>
      </div>
      {split ? (
        <div className="grid grid-cols-2 gap-2 p-2">
          {([["facility", "Facility (routine)", Hospital, "bg-eye-blue"], ["outreach", "Outreach (community)", Tent, "bg-eye-orange"]] as const).map(([k, label, Icon, bg]) => {
            const on = arm === k;
            return (
              <button key={k} type="button" onClick={() => setArm(k)} aria-pressed={on}
                className={`relative flex items-center gap-2 rounded-2xl border-2 p-3 text-left transition ${on ? `${bg} border-transparent text-primary-foreground shadow-md` : "border-border bg-background"}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${on ? "bg-primary-foreground/20" : `${bg} text-primary-foreground`}`}><Icon className="h-4 w-4" /></span>
                <span className="min-w-0"><span className="block text-sm font-extrabold leading-tight">{label}</span><span className={`block text-[11px] ${on ? "opacity-85" : "text-muted-foreground"}`}>{armTotals(split[k])} entries</span></span>
                {on && <motion.span layoutId="arm-dot" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-eye-gold" />}
              </button>
            );
          })}
        </div>
      ) : <p className="px-4 py-2 text-xs text-muted-foreground">Recording routine facility activities. Tick the box to record outreach separately for the same day.</p>}
      {split && (
        <label className={`mx-2 mb-2 flex flex-col gap-1 rounded-2xl border-2 bg-eye-orange/5 p-3 ${has("outreach") ? "border-destructive" : "border-eye-orange/40"}`}>
          <span className="flex items-center gap-2 text-sm font-bold text-eye-deep"><Tent className="h-4 w-4 text-eye-orange" /> Outreach community <span className="text-destructive">*</span></span>
          <Input value={S.outreachCommunity ?? ""} onChange={(e) => { const v = e.target.value.slice(0, 200); setF((p: any) => ({ ...p, summary: { ...p.summary, outreachCommunity: v } })); }} placeholder="e.g. Kofar Fada community, Dutse Ward" className="h-12 text-base" />
        </label>
      )}
      {split && <p className={`px-4 pb-2 text-xs font-bold ${arm === "facility" ? "text-eye-blue" : "text-eye-orange"}`}>Now entering: {arm === "facility" ? "Facility (routine)" : "Outreach (community)"} · report totals combine both</p>}
    </div>
  );
  const setC = (fn: (c: EyeCsom) => void) => setF((p: any) => { const c = structuredClone(p.csom ?? emptyCsom()); fn(c); return { ...p, csom: c }; });

  const disabledCount = patients.filter((p) => p.record.hasDisability).length;
  // When WG-SS screenings exist they are the source of truth for persons with
  // disability: override the manual figures by age band and sex.
  const wgRows = patients.map((p) => ({ sex: p.draft.sex, age_band: p.draft.age_band, has_disability: p.record.hasDisability }));
  const wgAvailable = !wgOnly && patients.length > 0;
  const wgSig = JSON.stringify(wgPwdByAge(wgRows));
  useEffect(() => {
    if (!wgAvailable) return;
    const byAge = JSON.parse(wgSig) as EyeSummary["pwdAge"];
    setF((p: any) => {
      if (JSON.stringify(p.summary.pwdAge) === wgSig) return p;
      return { ...p, summary: { ...p.summary, pwdAge: byAge, pwd: sumMF(byAge.a0_14, byAge.a15_39, byAge.a40) } };
    });
  }, [wgAvailable, wgSig]);
  const csomForValidation = csomOut;
  const issues = validateReport({
    facility: f.facility, date: f.date, summary: S, csom: csomForValidation, today: today(),
    state: f.state, lga: f.lga, preparedBy: f.prepared, confirmedBy: f.confirmed,
    attachments: wgOnly ? [/* not required in WG-SS-only mode */ { ref: "x", name: "", label: "x", mime: "", size: 0, kind: "document", captured_at: "" }] : f.attachments,
  });
  if (wgOnly) {
    // WG-SS-only entries carry no summary — drop summary-driven rules, keep identity rules.
    for (let i = issues.length - 1; i >= 0; i--) {
      const k = issues[i]!.field;
      if (k.startsWith("pwd") || k.startsWith("glasses") || k.startsWith("surgery") || k.startsWith("consult") || k.startsWith("csom") || k.startsWith("lenses") || k.startsWith("screen")) issues.splice(i, 1);
    }
    if (patients.length === 0) issues.push({ field: "patients", message: "Screen at least one patient with the WG-SS before saving.", level: "error" });
  } else {
    issues.push(...wgVsSummaryIssues(patients.length, disabledCount, S));
    issues.push(...wgAgeIssues(wgRows, S));
  }
  const gpsRequired = !wgOnly && eyeGpsRequired({ isNew: !existing, savedGps: existing?.gps });
  if (gpsRequired && !normEyeGps(f.gps)) issues.unshift({ field: "gps", message: EYE_GPS_REQUIRED_MESSAGE, level: "error" });
  const dup = !wgOnly && otherReports.find((r) => r.id !== existing?.id && r.report_date === f.date && r.facility_name.toLowerCase() === f.facility.trim().toLowerCase());
  if (dup) issues.unshift({ field: "date", message: `A report for ${f.facility} on ${f.date} already exists. Edit that report instead.`, level: "error" });
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const has = (prefix: string) => errors.some((e) => e.field.startsWith(prefix));
  const steps = STEPS.filter((s) => (wgOnly ? (WG_ONLY_STEPS as readonly string[]).includes(s.key) : true));
  const cur = steps[Math.min(step, steps.length - 1)];
  const stepErrors = (key: string) => errors.filter((e) => (key === "who" ? ["gps", "facility", "date", "state", "lga"].includes(e.field) : key === "consult" ? e.field.startsWith("pwd") || e.field.startsWith("consult") || e.field.startsWith("outreach") : key === "screening" ? e.field.startsWith("screen") : key === "surgery" ? e.field.startsWith("surgery") : key === "refraction" ? e.field.startsWith("lenses") || e.field.startsWith("glasses") : key === "referrals" ? e.field.startsWith("refer") : key === "csom" ? e.field.startsWith("csom.") : key === "patients" ? e.field.startsWith("patients") : key === "docs" ? e.field.startsWith("attachments") : key === "review" ? ["prepared", "confirmed"].includes(e.field) : false));

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    const added: EyeAttachment[] = [];
    for (const file of Array.from(files)) {
      try {
        const mime = file.type || "image/jpeg";
        const base = { name: file.name || "source document", mime, size: file.size, kind: "image" as const, label: "", captured_at: new Date().toISOString() };
        if (mode.kind === "user") {
          const path = `${projectId}/eye-reports/${submissionId.current}/${crypto.randomUUID()}.jpg`;
          const media = await queueOrUploadMedia(MEDIA_BUCKET, path, file, { upsert: false, contentType: mime });
          added.push({ ...base, ref: media.path });
          continue;
        }
        added.push({ ...base, ref: await fileToDataUrl(file), pending: true });
      } catch { toast.error(`Could not attach ${file.name}`); }
    }
    if (added.length) setF((p: any) => ({ ...p, attachments: [...p.attachments, ...added] }));
    if (added.some((a) => a.pending)) toast.info("Kept on this device — attachments upload with the report.");
    setUploading(false);
  };

  const patientPayloads = (reportId: string | null) => patients.map((p) => ({
    id: p.id ?? (p.id = crypto.randomUUID()),
    project_id: projectId, report_id: reportId, facility_id: f.facilityId || null, facility_name: f.facility.trim(),
    state: f.state || null, lga: f.lga || null, report_date: f.date, patient_label: p.draft.patient_label.trim(),
    sex: p.draft.sex || null, age_band: p.draft.age_band || null, wg_ss: p.record,
    has_disability: p.record.hasDisability, disability_domains: p.record.disabilityDomains,
  }));

  const submit = async () => {
    if (errors.length) { toast.error(errors[0]!.message); return; }
    if (warnings.length && !ack) { toast.warning("Please confirm the highlighted checks before saving."); return; }
    setSaving(true);
    try {
      if (mode.kind === "device") {
        if (!wgOnly) {
          const payload = { id: submissionId.current, project_id: projectId, facility_id: f.facilityId || null, facility_name: f.facility.trim(), state: f.state || null, lga: f.lga || null, report_date: f.date, summary: S, csom: csomOut, notes: f.notes.trim() || null, prepared_by: f.prepared.trim() || null, confirmed_by: f.confirmed.trim() || null, attachments: f.attachments, gps: normEyeGps(f.gps) };
          await saveDeviceReport(payload as any, { deviceId: mode.deviceId, projectId, label: mode.label });
        }
        if (patients.length) await saveDevicePatients(patientPayloads(wgOnly ? null : submissionId.current) as any, { deviceId: mode.deviceId, projectId, label: mode.label });
        toast.success(navigator.onLine ? "Saved and sending" : "Saved on this device — it will send when you are back online");
      } else {
        if (!wgOnly) {
          const payload = { id: submissionId.current, project_id: projectId, facility_id: f.facilityId || null, facility_name: f.facility.trim(), state: f.state || null, lga: f.lga || null, report_date: f.date, summary: S, csom: csomOut, notes: f.notes.trim() || null, prepared_by: f.prepared.trim() || null, confirmed_by: f.confirmed.trim() || null, attachments: f.attachments, gps: normEyeGps(f.gps) };
          const r = await saveReportWithPatients(payload as any, patientPayloads(submissionId.current) as any, mode.userId, !!existing);
          toast.success(r.queued ? "Saved offline — it will sync automatically" : "Daily report submitted");
        } else {
          const r = await savePatients(patientPayloads(null) as any, mode.userId);
          toast.success(r.queued ? "Saved offline — it will sync automatically" : `${patients.length} screening${patients.length === 1 ? "" : "s"} submitted`);
        }
      }
      await draftWrites.current;
      await clearEyeDraft(draftKey);
      localStorage.removeItem(draftKey);
      onSaved?.(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save"); }
    finally { setSaving(false); }
  };

  const kpis = wgOnly ? [
    { label: "Screened", value: patients.length, icon: Users, cls: "bg-eye-blue" },
    { label: "With disability", value: disabledCount, icon: Accessibility, cls: "bg-eye-violet" },
  ] : [
    { label: "Consulted", value: t(T.consulted), icon: Stethoscope, cls: "bg-eye-blue" },
    { label: "Surgeries", value: t(T.surgeries), icon: Scissors, cls: "bg-eye-teal" },
    { label: "Lenses", value: t(T.lenses), icon: Eye, cls: "bg-eye-violet" },
    { label: "Glasses", value: t(T.glasses), icon: Glasses, cls: "bg-eye-orange" },
  ];

  const states = getAllStates();
  const lgas = f.state ? getLGAsForState(f.state) : [];

  // Shared facility list: registered facilities plus every name ever used on a
  // report in this project, so a name typed once becomes a dropdown option for
  // all reporters (loaded from the shared, access-controlled reports table).
  const [known, setKnown] = useState<EyeFacility[]>(facilities);
  const [manualFacility, setManualFacility] = useState(false);
  useEffect(() => {
    void (async () => {
      const { rows } = await loadReports(projectId).catch(() => ({ rows: [] as EyeReportRow[] }));
      const byName = new Map<string, EyeFacility>();
      for (const x of facilities) byName.set(x.name.trim().toLowerCase(), x);
      for (const r of rows) {
        const k = r.facility_name.trim().toLowerCase();
        if (k && !byName.has(k)) byName.set(k, { id: "", name: r.facility_name.trim(), state: r.state, lga: r.lga });
      }
      setKnown([...byName.values()].sort((a, b) => a.name.localeCompare(b.name)));
    })();
  }, [projectId, facilities]);
  const facilityKnown = known.some((x) => x.name.trim().toLowerCase() === f.facility.trim().toLowerCase());
  const showManualFacility = manualFacility || known.length === 0 || (f.facility.trim() !== "" && !facilityKnown);
  const [dismissedVariant, setDismissedVariant] = useState("");
  const similarName = useMemo(() => (f.facility.trim().length >= 3 && !facilityKnown ? similarFacilityName(f.facility, known.map((x) => x.name)) : null), [f.facility, facilityKnown, known]);

  // Full-screen sheet: freeze the page underneath (signed-in and account-free alike)
  // so Android swipes scroll the form, not the workspace behind it.
  useEffect(() => {
    const b = document.body, h = document.documentElement;
    const prev = [b.style.overflow, h.style.overflow, b.style.overscrollBehavior];
    b.style.overflow = "hidden"; h.style.overflow = "hidden"; b.style.overscrollBehavior = "none";
    return () => { b.style.overflow = prev[0]!; h.style.overflow = prev[1]!; b.style.overscrollBehavior = prev[2]!; };
  }, []);

  return createPortal(
    <div data-eye-report-fullscreen className="fixed inset-0 z-[200] flex h-[100dvh] w-screen max-w-[100vw] flex-col overflow-hidden overscroll-contain bg-eye-sky pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="relative shrink-0 overflow-hidden bg-eye-deep text-primary-foreground">
        <img src={hero} alt="" width={1600} height={640} className="absolute inset-0 h-full w-full object-cover object-right opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-eye-deep via-eye-deep/90 to-eye-deep/30" />
        <div className="relative mx-auto flex max-w-5xl items-start justify-between gap-3 px-3 py-3 sm:px-4 sm:py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-eye-gold">State Ministry of Health · Primary Eye Care</p>
            <h1 className="mt-1 text-lg font-extrabold leading-tight sm:text-2xl">{wgOnly ? "Patient Disability Screening (WG-SS)" : "Eye Health Daily Facility Report"}</h1>
            <p className="mt-0.5 truncate text-xs opacity-80">{projectName}{!online && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-eye-gold px-2 py-0.5 font-semibold text-eye-ink"><CloudOff className="h-3 w-3" /> Offline — saving on device</span>}</p>
          </div>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close" className="shrink-0 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"><X className="h-5 w-5" /></Button>
        </div>
        <nav className="relative mx-auto flex max-w-5xl gap-1.5 overflow-x-auto px-4 pb-3" aria-label="Report steps">
          {steps.map((s, i) => {
            const done = i < step && stepErrors(s.key).length === 0; const active = i === step;
            return (
              <button key={s.key} type="button" onClick={() => setStep(i)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? "border-eye-gold bg-eye-gold text-eye-ink" : "border-primary-foreground/20 bg-primary-foreground/10"} ${s.key === "csom" && !active ? "animate-pulse border-eye-gold/70" : ""}`}>
                {done ? <Check className="h-3.5 w-3.5" /> : <s.icon className="h-3.5 w-3.5" />}{i + 1}. {s.label}
                {stepErrors(s.key).length > 0 && i < step && <span className="h-2 w-2 rounded-full bg-eye-rose" />}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="shrink-0 border-b bg-card">
        <div className={`mx-auto grid max-w-5xl gap-2 px-4 py-2 ${wgOnly ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
          {kpis.map((k) => (
            <div key={k.label} className="flex items-center gap-2 rounded-xl border bg-background px-2 py-1.5">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${k.cls} text-primary-foreground`}><k.icon className="h-3.5 w-3.5" /></span>
              <div className="min-w-0"><p className="text-base font-extrabold leading-none tabular-nums">{k.value}</p><p className="truncate text-[10px] text-muted-foreground">{k.label}</p></div>
            </div>
          ))}
        </div>
      </div>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain records-scroll">
        <div className="mx-auto w-full max-w-5xl px-3 py-4 pb-24 sm:px-4 sm:py-5">
          <AnimatePresence mode="wait">
            <motion.section key={cur!.key} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }} className="space-y-3">
              {cur!.key === "who" && (
                <div className="grid gap-4 md:grid-cols-2">
                  {!wgOnly && <EyeGpsCapture required={gpsRequired} value={f.gps} busy={gpsCapture.busy} error={gpsCapture.error} onCapture={gpsCapture.capture} onRemove={() => { gpsCapture.cancel(); setF((previous: typeof initial) => ({ ...previous, gps: null })); }} />}
                  <label className="space-y-1.5 rounded-2xl border bg-card p-4 shadow-xs md:col-span-2">
                    <span className="flex items-center gap-2 text-sm font-bold"><Building2 className="h-4 w-4 text-eye-blue" /> Reporting facility <span className="text-destructive">*</span></span>
                    {!showManualFacility ? (
                      <>
                        <select
                          aria-label="Reporting facility"
                          value={known.find((x) => x.name.trim().toLowerCase() === f.facility.trim().toLowerCase())?.id || known.find((x) => x.name.trim().toLowerCase() === f.facility.trim().toLowerCase())?.name || ""}
                          onChange={(e) => {
                            if (e.target.value === "__new__") { setManualFacility(true); selectFacility({ id: "", name: "" }); return; }
                            const x = known.find((y) => (y.id || y.name) === e.target.value);
                            selectFacility(x ?? { id: "", name: "" });
                          }}
                          className={`h-12 w-full rounded-md border bg-background px-3 text-base ${has("facility") ? "border-destructive" : ""}`}
                        >
                          <option value="">Select facility…</option>
                          {known.map((x) => <option key={x.id || x.name} value={x.id || x.name}>{x.name}{x.lga ? ` — ${x.lga}` : ""}</option>)}
                          <option value="__new__">＋ Add a new facility…</option>
                        </select>
                        <p className="text-[11px] text-muted-foreground">Every facility entered once appears here for all reporters.</p>
                      </>
                    ) : (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input value={f.facility} onChange={(e) => setF({ ...f, facilityId: "", facility: e.target.value.slice(0, 200) })} placeholder="Type the facility name" className="h-12 text-base" autoFocus={manualFacility} />
                        {known.length > 0 && (
                          <Button type="button" variant="outline" className="h-12 shrink-0" onClick={() => setManualFacility(false)}>Choose from list</Button>
                        )}
                      </div>
                    )}
                    {showManualFacility && similarName && dismissedVariant !== f.facility.trim().toLowerCase() && (
                      <div role="alert" className="mt-2 rounded-xl border border-eye-gold bg-eye-gold/10 p-3">
                        <p className="text-sm font-semibold">Possible duplicate facility name</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">"{f.facility.trim()}" looks like the existing facility <strong className="text-foreground">{similarName}</strong>. Please standardise to one name so reports add up correctly.</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button type="button" size="sm" onClick={() => {
                            const x = known.find((y) => y.name === similarName);
                            setF({ ...f, facilityId: x?.id ?? "", facility: similarName, state: x?.state || f.state, lga: x?.lga || f.lga });
                            setManualFacility(false);
                          }}>Use "{similarName}"</Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => setDismissedVariant(f.facility.trim().toLowerCase())}>It's a different facility</Button>
                        </div>
                      </div>
                    )}
                  </label>
                  <label className="space-y-1.5 rounded-2xl border bg-card p-4 shadow-xs">
                    <span className="flex items-center gap-2 text-sm font-bold"><CalendarDays className="h-4 w-4 text-eye-blue" /> Report date <span className="text-destructive">*</span></span>
                    <Input aria-label="Report date" type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={`h-12 text-base ${has("date") ? "border-destructive" : ""}`} />
                  </label>
                  <div className="rounded-2xl border bg-card p-4 shadow-xs">
                    <span className="text-sm font-bold">Location <span className="text-destructive">*</span></span>
                    <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
                      <GeoCombobox label="State" value={f.state} options={states} placeholder="Select state"
                        onSelect={(v) => setF({ ...f, state: v, lga: "" })} />
                      <GeoCombobox label="LGA" value={f.lga} options={lgas} disabled={!f.state}
                        placeholder={f.state ? "Select LGA" : "Pick a state first"}
                        onSelect={(v) => setF({ ...f, lga: v })} />
                    </div>
                    {(has("state") || has("lga")) && <p className="mt-2 text-xs font-medium text-destructive">State and LGA are required.</p>}
                  </div>
                </div>
              )}

              {cur!.key === "consult" && (
                <>
                  <ArmSwitch />
                  <h2 className="text-lg font-extrabold text-eye-deep">Persons consulted today</h2>
                  <AgeMFBlock label="Persons consulted" icon={Stethoscope} tone="text-eye-blue" value={A.consult} invalid={has("consult")} onChange={(v) => setA((s) => { s.consult = v; })} />
                  {split && <div className="flex justify-between rounded-2xl bg-eye-blue px-4 py-3 font-bold text-primary-foreground"><span>Total consulted (facility + outreach)</span><span className="tabular-nums">M {T.consulted.m} · F {T.consulted.f} · T {t(T.consulted)}</span></div>}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <h3 className="text-base font-extrabold text-eye-deep">Persons with disability</h3>
                    {wgAvailable
                      ? <span className="rounded-full bg-eye-violet/15 px-3 py-1 text-xs font-bold text-eye-violet">From WG-SS screenings · {patients.length} patient{patients.length === 1 ? "" : "s"}</span>
                      : <span className="text-xs text-muted-foreground">Enter manually, or screen patients in step “Patients · WG-SS” to fill automatically.</span>}
                  </div>
                  {AGE_BANDS.map((b) => wgAvailable ? (
                    <div key={b.key} className={`grid grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] items-center gap-2 rounded-2xl border bg-eye-violet/5 p-3 ${has(`pwd.${b.key}`) ? "border-destructive" : ""}`}>
                      <span className="flex items-center gap-2 text-sm font-semibold"><Accessibility className="h-4 w-4 text-eye-violet" />{b.label}</span>
                      <span className="text-center text-lg font-bold tabular-nums">{S.pwdAge[b.key].m}</span><span className="text-center text-lg font-bold tabular-nums">{S.pwdAge[b.key].f}</span>
                      <span className="min-w-12 rounded-xl bg-eye-violet px-2 py-2 text-center text-lg font-extrabold text-primary-foreground">{t(S.pwdAge[b.key])}</span>
                    </div>
                  ) : (
                    <MFRow key={b.key} label={b.label} icon={Accessibility} tone="text-eye-violet" value={S.pwdAge[b.key]} invalid={has(`pwd.${b.key}`)} onChange={(v) => setS((s) => { s.pwdAge[b.key] = v; s.pwd = sumMF(s.pwdAge.a0_14, s.pwdAge.a15_39, s.pwdAge.a40); })} />
                  ))}
                  <div className="grid grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] items-center gap-2 rounded-2xl bg-eye-violet p-3 text-primary-foreground">
                    <span className="text-sm font-bold">Total persons with disability</span><span className="text-center text-lg font-bold">{S.pwd.m}</span><span className="text-center text-lg font-bold">{S.pwd.f}</span><span className="min-w-12 rounded-xl bg-eye-gold px-2 py-2 text-center text-lg font-extrabold text-eye-ink">{t(S.pwd)}</span>
                  </div>
                  {errors.filter((e) => e.field.startsWith("pwd") || e.field.startsWith("patients.")).map((e, i) => <p key={i} className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">{e.message}</p>)}
                </>
              )}

              {cur!.key === "screening" && (
                <>
                  <ArmSwitch />
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-eye-blue via-eye-deep to-eye-deep p-5 text-primary-foreground shadow-lg">
                    <ScanEye className="absolute -right-3 -top-3 h-24 w-24 opacity-15" />
                    <p className="text-xs font-bold uppercase tracking-widest text-eye-gold">Eye screening</p>
                    <p className="mt-1 text-xl font-extrabold">Persons screened by condition</p>
                    <p className="mt-0.5 text-xs opacity-85">Record by age group and sex. Children 0–14 yrs are recorded as boys and girls.</p>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {SCREEN_ITEMS.map((i) => (
                      <AgeMFBlock key={i.key} label={i.label} icon={i.key === "refractive" ? Glasses : i.key === "other" ? Sparkles : Eye} tone="text-eye-blue"
                        value={A.ages[`screen.${i.key}`]!} invalid={has(`screen.${i.key}`)} onChange={(v) => setAge(`screen.${i.key}`, v)}>
                        {i.key === "other" && t(A.screen.other) > 0 && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="pt-1">
                            <label className="text-xs font-bold">Specify other eye condition(s) <span className="text-destructive">*</span></label>
                            <Input autoFocus value={A.screenOther} onChange={(e) => { const v = e.target.value.slice(0, 300); setA((s) => { s.screenOther = v; }); }}
                              placeholder="e.g. Pterygium, conjunctivitis" className={`mt-1 h-12 text-base ${has("screen.otherSpecify") ? "border-destructive" : ""}`} />
                          </motion.div>
                        )}
                      </AgeMFBlock>
                    ))}
                  </div>
                </>
              )}

              {cur!.key === "surgery" && (
                <>
                  <ArmSwitch />
                  <h2 className="text-lg font-extrabold text-eye-deep">Surgeries</h2>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {SURGERY_ITEMS.map((i) => <AgeMFBlock key={i.key} label={i.label} icon={Scissors} tone="text-eye-teal" value={A.ages[`surgery.${i.key}`]!} onChange={(v) => setAge(`surgery.${i.key}`, v)} />)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-eye-gold bg-eye-gold/10 p-3">
                    <p className="text-sm"><strong>CSOM outcome monitoring</strong> is recorded separately with its own number of surgeries, including follow-ups of earlier operations.</p>
                    <Button size="sm" variant="outline" onClick={() => setStep(steps.findIndex((s) => s.key === "csom"))}>Open CSOM episode <ArrowRight className="ml-1 h-4 w-4" /></Button>
                  </div>
                </>
              )}

              {cur!.key === "refraction" && (
                <div className="space-y-4"><ArmSwitch /><div className="grid gap-5 lg:grid-cols-2">
                  {(["lenses", "glasses"] as const).map((grp) => (
                    <div key={grp} className="space-y-2">
                      <h2 className={`flex items-center gap-2 text-lg font-extrabold ${grp === "lenses" ? "text-eye-violet" : "text-eye-orange"}`}>{grp === "lenses" ? <Eye className="h-5 w-5" /> : <Glasses className="h-5 w-5" />}{grp === "lenses" ? "Refraction — lenses" : "Glasses dispensed"}</h2>
                      {LENS_TYPES.map((l) => <AgeMFBlock key={l.key} label={l.label} tone={grp === "lenses" ? "text-eye-violet" : "text-eye-orange"} icon={grp === "lenses" ? Eye : Glasses} value={A.ages[`${grp}.${l.key}`]!} invalid={grp === "glasses" && warnings.some((w) => w.field.startsWith("glasses"))} onChange={(v) => setAge(`${grp}.${l.key}`, v)} />)}
                      <div className={`flex justify-between rounded-2xl px-4 py-3 font-bold text-primary-foreground ${grp === "lenses" ? "bg-eye-violet" : "bg-eye-orange"}`}><span>Total</span><span className="tabular-nums">M {totals(A)[grp].m} · F {totals(A)[grp].f} · T {t(totals(A)[grp])}</span></div>
                    </div>
                  ))}
                </div></div>
              )}

              {cur!.key === "referrals" && (
                <div className="space-y-4"><ArmSwitch />
                  <p className="rounded-2xl border bg-card p-3 text-xs text-muted-foreground">Follows the WHO integrated people-centred eye care (IPEC) referral pathway: record where patients were <strong className="text-foreground">referred in from</strong> and the condition each patient was <strong className="text-foreground">referred out for</strong>. Count each patient once per direction.</p>
                  <div className="grid gap-5 lg:grid-cols-2">
                    {([["referIn", "Referrals in — received from", REFER_IN, "text-eye-teal", "bg-eye-teal"], ["referOut", "Referrals out — sent for", REFER_OUT, "text-eye-orange", "bg-eye-orange"]] as const).map(([grp, title, items, tone, bg]) => {
                      const tot = sumMF(...Object.values(A[grp]));
                      return (
                        <div key={grp} className="space-y-2">
                          <h2 className={`flex items-center gap-2 text-lg font-extrabold ${tone}`}>{grp === "referIn" ? <ArrowLeft className="h-5 w-5" /> : <ArrowRight className="h-5 w-5" />}{title}</h2>
                          <MFHead />
                          {items.map((r) => <MFRow key={r.key} label={r.label} tone={tone} value={A[grp][r.key]!} invalid={grp === "referOut" && has("refer.out")} onChange={(v) => setA((s) => { s[grp][r.key] = v; })} />)}
                          <div className={`flex justify-between rounded-2xl px-4 py-3 font-bold text-primary-foreground ${bg}`}><span>Total</span><span className="tabular-nums">M {tot.m} · F {tot.f} · T {t(tot)}</span></div>
                        </div>
                      );
                    })}
                  </div>
                  {split && <div className="flex justify-between rounded-2xl bg-eye-deep px-4 py-3 text-sm font-bold text-primary-foreground"><span>Day total (facility + outreach)</span><span className="tabular-nums">In {t(T.referIn)} · Out {t(T.referOut)}</span></div>}
                </div>
              )}

              {cur!.key === "csom" && (() => { const C = f.csom ?? emptyCsom(); return (
                <motion.div initial={{ rotateX: -8 }} animate={{ rotateX: 0 }} className="space-y-4">
                  <div className="rounded-3xl bg-gradient-to-br from-eye-teal via-eye-teal to-eye-deep p-5 text-primary-foreground shadow-lg">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-eye-gold"><ScanEye className="h-4 w-4" /> Cataract Surgery Outcome Monitoring</p>
                    <p className="mt-1 text-2xl font-extrabold">{C.surgeries} surgeries this episode</p>
                    <p className="text-xs opacity-80">A general episode, like follow-up — not tied to today's summary surgeries. Leave blank if not monitored today.</p>
                  </div>
                  <div className={`rounded-2xl border bg-card p-4 shadow-xs ${has("csom.surgeries") ? "border-destructive" : ""}`}>
                    <p className="text-sm font-bold">Number of surgeries (CSOM)</p>
                    <p className="text-xs text-muted-foreground">Denominator for the IOL and biometry percentages.</p>
                    <div className="mt-2 w-32"><NumberCell label="Number of surgeries for CSOM" value={C.surgeries} invalid={has("csom.surgeries")} onChange={(v) => setC((c) => { c.surgeries = v; })} /></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([["biometry", "Surgeries done after biometry"], ["iol", "Surgeries with IOL"]] as const).map(([k, label]) => (
                      <div key={k} className={`rounded-2xl border bg-card p-4 shadow-xs ${has(`csom.${k}`) ? "border-destructive" : ""}`}>
                        <p className="text-sm font-bold">{label}</p>
                        <div className="mt-2 flex items-center gap-3"><div className="w-24"><NumberCell label={label} value={C[k]} onChange={(v) => setC((c) => { c[k] = v; })} /></div>
                          <div className="flex-1"><div className="h-3 overflow-hidden rounded-full bg-muted"><motion.div className="h-full bg-eye-teal" animate={{ width: `${Math.min(100, pct(C[k], C.surgeries))}%` }} /></div><p className="mt-1 text-right text-lg font-extrabold text-eye-teal">{pct(C[k], C.surgeries)}%</p></div></div>
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([["dischargeSurgeries", "Surgeries · At discharge", "Validates Section 2 outcomes"], ["followupSurgeries", "Surgeries · Follow up (≥ 4 weeks)", "Validates Section 3 outcomes"]] as const).map(([k, label, hint]) => (
                      <div key={k} className={`rounded-2xl border bg-card p-4 shadow-xs ${has(`csom.${k}`) ? "border-destructive" : ""}`}>
                        <p className="text-sm font-bold">{label}</p>
                        <p className="text-xs text-muted-foreground">{hint}</p>
                        <div className="mt-2 w-32"><NumberCell label={label} value={C[k] ?? 0} invalid={has(`csom.${k}`)} onChange={(v) => setC((c) => { c[k] = v; })} /></div>
                      </div>
                    ))}
                  </div>
                  <VaTable title="Section 2 · At discharge" colA="Presenting" colB="With pinhole" ceiling={C.dischargeSurgeries ?? C.surgeries} a={C.discharge.presenting} b={C.discharge.pinhole} onA={(v) => setC((c) => { c.discharge.presenting = v; })} onB={(v) => setC((c) => { c.discharge.pinhole = v; })} />
                  <VaTable title="Section 3 · Follow up (≥ 4 weeks)" colA="Presenting" colB="Pinhole / BCVA" ceiling={C.followupSurgeries ?? C.surgeries} a={C.followup.presenting} b={C.followup.bcva} onA={(v) => setC((c) => { c.followup.presenting = v; })} onB={(v) => setC((c) => { c.followup.bcva = v; })} />
                  {issues.filter((i) => i.field.startsWith("csom.")).map((i, k) => (
                    <p key={k} role="alert" className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-medium ${i.level === "error" ? "border-destructive bg-destructive/10 text-destructive" : "border-eye-gold bg-eye-gold/10 text-eye-ink"}`}><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{i.message}</p>
                  ))}
                </motion.div>
              ); })()}

              {cur!.key === "patients" && (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-eye-violet via-eye-blue to-eye-deep p-5 text-primary-foreground shadow-lg">
                    <Accessibility className="absolute -right-3 -top-3 h-24 w-24 opacity-15" />
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-eye-gold"><Sparkles className="h-4 w-4" /> Washington Group Short Set</p>
                    <p className="mt-1 text-xl font-extrabold">Screen every patient individually</p>
                    <p className="mt-0.5 max-w-lg text-xs opacity-85">Six short questions per patient identify functional difficulties. The dashboard aggregates patients seen and their disability domains.</p>
                    {!wgOnly && t(T.consulted) > 0 && (
                      <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary-foreground/15 px-3 py-1.5 text-xs font-semibold">
                        <Users className="h-3.5 w-3.5" /> {patients.length} of {t(T.consulted)} consulted patients screened
                        {patients.length !== t(T.consulted) && <span className="rounded-full bg-eye-gold px-2 py-0.5 text-eye-ink">incomplete</span>}
                      </div>
                    )}
                  </div>

                  {wizard.open ? (
                    <WgPatientWizard
                      initial={wizard.index !== null ? patients[wizard.index]!.draft : undefined}
                      suggestedLabel={`Patient ${patients.length + 1}`}
                      onCancel={() => setWizard({ open: false, index: null })}
                      onSave={(draft, record) => {
                        setPatients((p) => wizard.index !== null ? p.map((x, i) => (i === wizard.index ? { ...x, id: crypto.randomUUID(), draft, record } : x)) : [...p, { id: crypto.randomUUID(), draft, record }]);
                        setWizard({ open: false, index: null });
                      }}
                    />
                  ) : (
                    <>
                      <Button type="button" onClick={() => setWizard({ open: true, index: null })} className="h-12 w-full bg-eye-violet text-base font-bold hover:bg-eye-violet/90 sm:w-auto">
                        <Accessibility className="mr-2 h-5 w-5" /> Screen a patient
                      </Button>
                      {patients.length === 0 && (
                        <div className="rounded-2xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
                          No patients screened yet. Tap <span className="font-semibold text-foreground">Screen a patient</span> to begin — you can also do this later, even before the daily summary is entered.
                        </div>
                      )}
                      <ul className="space-y-2">
                        {patients.map((p, i) => (
                          <motion.li key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                            className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-xs">
                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground ${p.record.hasDisability ? "bg-eye-violet" : "bg-status-success"}`}>
                              <Accessibility className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-bold">{p.draft.patient_label}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {p.draft.sex === "m" ? "Male" : p.draft.sex === "f" ? "Female" : "—"} · {AGE_BANDS.find((b) => b.key === p.draft.age_band)?.label ?? "—"} ·{" "}
                                {p.record.hasDisability ? <span className="font-semibold text-eye-violet">{p.record.disabilityDomains.join(", ")}</span> : "No disability identified"}
                              </span>
                            </span>
                            <Button size="icon" variant="ghost" aria-label="Edit screening" onClick={() => setWizard({ open: true, index: i })}><Pencil className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" aria-label="Remove screening" onClick={() => setPatients((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </motion.li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {cur!.key === "docs" && (
                <div className="space-y-4">
                  <div className="rounded-3xl bg-gradient-to-br from-eye-orange to-eye-rose p-5 text-primary-foreground shadow-lg">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-eye-gold"><Paperclip className="h-4 w-4" /> Source documents <span className="text-primary-foreground">*</span></p>
                    <p className="mt-1 text-xl font-extrabold">Photograph the records behind these figures</p>
                    <p className="mt-0.5 max-w-lg text-xs opacity-90">Attach clear photos of the register pages, tally sheets or theatre log these numbers came from. Label each one so reviewers can verify the report.</p>
                  </div>
                  <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
                    onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
                  <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
                    onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
                  <div className="grid grid-cols-2 gap-3">
                    <motion.button type="button" whileTap={{ scale: 0.96 }} disabled={uploading} onClick={() => camRef.current?.click()}
                      className="group relative flex flex-col items-center gap-2 overflow-hidden rounded-3xl bg-gradient-to-br from-eye-teal to-eye-blue p-5 text-primary-foreground shadow-lg disabled:opacity-60">
                      <motion.span animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 2.2 }} className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-foreground/20 ring-4 ring-primary-foreground/30"><Camera className="h-7 w-7" /></motion.span>
                      <span className="text-sm font-extrabold">Snap a photo</span><span className="text-[11px] opacity-85">Opens the camera</span>
                    </motion.button>
                    <motion.button type="button" whileTap={{ scale: 0.96 }} disabled={uploading} onClick={() => fileRef.current?.click()}
                      className="relative flex flex-col items-center gap-2 overflow-hidden rounded-3xl bg-gradient-to-br from-eye-violet to-eye-rose p-5 text-primary-foreground shadow-lg disabled:opacity-60">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-foreground/20 ring-4 ring-primary-foreground/30">{uploading ? <Loader2 className="h-7 w-7 animate-spin" /> : <Upload className="h-7 w-7" />}</span>
                      <span className="text-sm font-extrabold">Upload from device</span><span className="text-[11px] opacity-85">Choose one or many</span>
                    </motion.button>
                  </div>
                  {f.attachments.length === 0 && (
                    <div className={`rounded-2xl border border-dashed p-6 text-center text-sm ${has("attachments") ? "border-destructive text-destructive" : "text-muted-foreground"}`}>
                      At least one source document photo is required before this report can be submitted.
                    </div>
                  )}
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {f.attachments.map((a: EyeAttachment, i: number) => (
                      <li key={i} className="space-y-2 rounded-2xl border bg-card p-3 shadow-xs">
                        {a.mime.startsWith('image/') && <SourcePhotoPreview refPath={a.ref} label={a.label} />}
                        <div className="flex items-center gap-2">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-eye-orange/15 text-eye-orange"><ImagePlus className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">{a.name}</span>
                            <span className="block text-[11px] text-muted-foreground">{a.pending ? "On this device — uploads with the report" : "Uploaded"}</span>
                          </span>
                          <Button size="icon" variant="ghost" aria-label="Remove attachment" onClick={() => setF((p: any) => ({ ...p, attachments: p.attachments.filter((_: any, j: number) => j !== i) }))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                        <Input value={a.label} placeholder="Label, e.g. Outpatient register p.4 *"
                          onChange={(e) => setF((p: any) => ({ ...p, attachments: p.attachments.map((x: EyeAttachment, j: number) => (j === i ? { ...x, label: e.target.value.slice(0, 120) } : x)) }))}
                          className={`h-10 text-sm ${!a.label.trim() && has("attachments") ? "border-destructive" : ""}`} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cur!.key === "review" && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5 rounded-2xl border bg-card p-4 shadow-xs"><span className="text-sm font-bold">Prepared by <span className="text-destructive">*</span></span><Input value={f.prepared} onChange={(e) => setF({ ...f, prepared: e.target.value.slice(0, 120) })} placeholder="Data clerk name" className={`h-12 ${has("prepared") ? "border-destructive" : ""}`} /></label>
                    <label className="space-y-1.5 rounded-2xl border bg-card p-4 shadow-xs"><span className="text-sm font-bold">Confirmed by <span className="text-destructive">*</span></span><Input value={f.confirmed} onChange={(e) => setF({ ...f, confirmed: e.target.value.slice(0, 120) })} placeholder="Facility in-charge" className={`h-12 ${has("confirmed") ? "border-destructive" : ""}`} /></label>
                  </div>
                  <label className="block space-y-1.5 rounded-2xl border bg-card p-4 shadow-xs"><span className="text-sm font-bold">Notes (optional)</span><Textarea value={f.notes} maxLength={2000} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={3} /></label>
                  <div className="rounded-2xl border bg-card p-4 shadow-xs">
                    <p className="mb-3 flex items-center gap-2 text-sm font-bold"><ShieldCheck className="h-4 w-4 text-status-success" /> Data quality checks</p>
                    {issues.length === 0 && <p className="text-sm text-status-success">All checks passed — this report is ready.</p>}
                    <ul className="space-y-2">{issues.map((i, k) => (
                      <li key={k} className={`flex gap-2 rounded-xl p-2.5 text-sm ${i.level === "error" ? "bg-destructive/10 text-destructive" : "bg-eye-gold/15 text-eye-ink"}`}><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{i.message}</li>
                    ))}</ul>
                    {warnings.length > 0 && errors.length === 0 && (
                      <label className="mt-3 flex items-center gap-2 text-sm font-medium"><Checkbox checked={ack} onCheckedChange={(v) => setAck(!!v)} /> I have checked these figures and they are correct.</label>
                    )}
                  </div>
                </div>
              )}

              {cur!.key !== "review" && cur!.key !== "patients" && stepErrors(cur!.key).map((e, i) => (
                <p key={i} className="flex gap-2 rounded-xl bg-destructive/10 p-2.5 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{e.message}</p>
              ))}
            </motion.section>
          </AnimatePresence>

          {!wizard.open && (
            <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4">
              <Button variant="outline" className="h-12" onClick={() => (step === 0 ? onClose() : setStep(step - 1))}><ArrowLeft className="mr-1 h-4 w-4" />{step === 0 ? "Cancel" : "Back"}</Button>
              {cur!.key !== "review" ? (
                <Button className="h-12 bg-eye-blue hover:bg-eye-blue/90" onClick={() => setStep(Math.min(step + 1, steps.length - 1))}>Next<ArrowRight className="ml-1 h-4 w-4" /></Button>
              ) : (
                <Button className="h-12 bg-eye-teal hover:bg-eye-teal/90" onClick={submit} disabled={saving || errors.length > 0 || (warnings.length > 0 && !ack)}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}{wgOnly ? "Submit screenings" : existing ? "Save changes" : "Submit daily report"}
                </Button>
              )}
            </div>
          )}
        </div>
      </main>
      <ScrollRail target={scrollRef} elevated />
    </div>,
    document.body,
  );
}
