import { lazy, Suspense, useContext, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FlaskConical, ListOrdered, Pencil, Plus, Trash2, TrendingDown, Info, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { resolveChecklistValue, type RespondentRow } from "./checklistSchema";
import { MdaLensBoundaryContext } from "./MdaLensBoundary";
import { useAuth } from "@/hooks/useAuth";
import { rowInLensScope } from "@/lib/mdaLens/config";
import { TablePagination, usePagedRows } from "./tablePagination";
import {
  analyseTrachoma, isTrachomaCampaign, trachomaInsights, surveyIntervals, supervisionByLga, eliminationStatus, STATUS_LABEL, TF_THRESHOLD, TT_THRESHOLD, COVERAGE_TARGET, whoRounds,
  type Estimate, type LgaFindings, type TrachomaSurvey,
} from "@/lib/isc/trachomaAnalysis";

const TrachomaTransmissionModel = lazy(() => import("./TrachomaTransmissionModel"));
const TrachomaJointRiskSimulation = lazy(() => import("./TrachomaJointRiskSimulation"));
const TrachomaSurveyUpload = lazy(() => import("./TrachomaSurveyUpload"));

const TrachomaRoundsEditor = lazy(() => import("./TrachomaRoundsEditor"));

/** The mathematical model, its simulations and every forecast derived from them
 *  are for the Owner (and Co-owners) and Super Admins only. */
export function canViewTrachomaModel(a: { isOwner?: boolean | undefined; isOwnerLevel?: boolean | undefined; isSuperAdmin?: boolean | undefined }): boolean {
  return a.isOwner === true || a.isOwnerLevel === true || a.isSuperAdmin === true;
}

const SURVEY_TYPES: Record<string, string> = { baseline: "Baseline survey", impact: "Impact survey (TIS)", surveillance: "Surveillance survey (TSS)", other: "Other / routine estimate" };

const pct = (e: Estimate | null | undefined, digits = 0) => (e?.pct == null ? "—" : `${e.pct.toFixed(digits)}%`);
const ci = (e: Estimate) => (e.pct == null || e.low == null ? "" : `95% CI ${e.low.toFixed(0)}–${e.high!.toFixed(0)}%`);
const tone = (v: number | null, good: number, higherIsBetter = true) => {
  if (v == null) return "text-muted-foreground";
  const ok = higherIsBetter ? v >= good : v <= good;
  return ok ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
};

function useIsAdmin() {
  return useQuery({
    queryKey: ["trachoma-is-admin"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return false;
      const { data, error } = await supabase.rpc("is_admin", { _user_id: u.user.id });
      if (error) return false;
      return !!data;
    },
  });
}

function Meter({ value, target, label, invert = false, sub }: { value: number | null; target: number; label: string; invert?: boolean | undefined; sub?: string | undefined }) {
  const v = value ?? 0;
  const ok = value != null && (invert ? v <= target : v >= target);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className={`tabular-nums font-semibold ${value == null ? "text-muted-foreground" : ok ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{value == null ? "No data" : `${v.toFixed(0)}%`}</span>
      </div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${ok ? "bg-emerald-500" : "bg-rose-500"}`} style={{ width: `${Math.min(100, v)}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-foreground/70" style={{ left: `${target}%` }} title={`Benchmark ${target}%`} />
      </div>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string | undefined }) {
  return (
    <div className="checklist-kpi-3d rounded-xl border bg-card p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{sub}</p>}
    </div>
  );
}

const emptyForm = (state = "", lga = ""): TrachomaSurvey => ({ state, lga, survey_year: new Date().getFullYear(), survey_type: "impact", tf_prevalence: null, tf_ci_low: null, tf_ci_high: null, tt_prevalence: null, mda_rounds_since: null, source: "", notes: "" });

function SurveyDialog({ open, onClose, initial, areas }: { open: boolean; onClose: () => void; initial: TrachomaSurvey | null; areas: { state: string; lga: string }[] }) {
  const qc = useQueryClient();
  const [f, setF] = useState<TrachomaSurvey>(initial ?? emptyForm());
  const [err, setErr] = useState<string | null>(null);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const save = useMutation({
    mutationFn: async () => {
      const tf = f.tf_prevalence, tt = f.tt_prevalence;
      if (!f.state.trim() || !f.lga.trim()) throw new Error("Choose the State and LGA.");
      if (tf == null && tt == null) throw new Error("Enter TF and/or TT prevalence.");
      for (const [n, v, max] of [["TF", tf, 100], ["TF lower limit", f.tf_ci_low, 100], ["TF upper limit", f.tf_ci_high, 100], ["TT", tt, 100]] as const)
        if (v != null && (!Number.isFinite(v) || v < 0 || v > max)) throw new Error(`${n} must be between 0 and ${max}%.`);
      if (f.tf_ci_low != null && f.tf_ci_high != null && f.tf_ci_low > f.tf_ci_high) throw new Error("The lower confidence limit must not exceed the upper limit.");
      if (!Number.isInteger(f.survey_year) || f.survey_year < 1990 || f.survey_year > 2100) throw new Error("Enter a valid survey year.");
      if (f.mda_rounds_since != null && (!Number.isInteger(f.mda_rounds_since) || f.mda_rounds_since < 0 || f.mda_rounds_since > 30)) throw new Error("Actual MDA rounds must be a whole number from 0 to 30, or blank when unknown.");
      const row = { state: f.state.trim(), lga: f.lga.trim(), survey_year: f.survey_year, survey_type: f.survey_type, tf_prevalence: tf, tf_ci_low: f.tf_ci_low ?? null, tf_ci_high: f.tf_ci_high ?? null, tt_prevalence: tt, mda_rounds_since: f.mda_rounds_since ?? null, source: f.source?.trim() || null, notes: f.notes?.trim() || null, updated_at: new Date().toISOString() };
      const q = initial?.id
        ? supabase.from("trachoma_lga_surveys").update(row).eq("id", initial.id).select("id")
        : supabase.from("trachoma_lga_surveys").insert(row).select("id");
      const { data, error } = await q;
      if (error) throw new Error(error.code === "23505" ? "A survey of this type and year already exists for this LGA — edit it instead." : error.message);
      if (!data?.length) throw new Error("The survey was not saved. Only administrators can record prevalence data.");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); toast.success("Prevalence survey saved"); onClose(); },
    onError: (e: Error) => setErr(e.message),
  });
  const states = [...new Set(areas.map((a) => a.state))].sort();
  const lgas = areas.filter((a) => !f.state || a.state === f.state).map((a) => a.lga).sort();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? "Edit" : "Record"} Trachoma prevalence survey</DialogTitle>
          <DialogDescription>Enter results of a population-based survey for one LGA (evaluation unit): TF in children 1–9 years and TT in people aged 15 years and above.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="tr-state">State</Label>
            <Input id="tr-state" list="tr-states" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} placeholder="e.g. Kano" />
            <datalist id="tr-states">{states.map((x) => <option key={x} value={x} />)}</datalist></div>
          <div className="space-y-1"><Label htmlFor="tr-lga">LGA</Label>
            <Input id="tr-lga" list="tr-lgas" value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value })} placeholder="e.g. Dala" />
            <datalist id="tr-lgas">{lgas.map((x) => <option key={x} value={x} />)}</datalist></div>
          <div className="space-y-1"><Label htmlFor="tr-year">Survey year</Label><Input id="tr-year" type="number" inputMode="numeric" value={f.survey_year} onChange={(e) => setF({ ...f, survey_year: Number(e.target.value) })} /></div>
          <div className="space-y-1"><Label>Survey type</Label>
            <Select value={f.survey_type} onValueChange={(v) => setF({ ...f, survey_type: v })}>
              <SelectTrigger aria-label="Survey type"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(SURVEY_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="space-y-1"><Label htmlFor="tr-tf">TF prevalence, children 1–9 (%)</Label><Input id="tr-tf" type="number" step="0.1" min={0} max={100} value={f.tf_prevalence ?? ""} onChange={(e) => setF({ ...f, tf_prevalence: num(e.target.value) })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label htmlFor="tr-lo">95% CI low</Label><Input id="tr-lo" type="number" step="0.1" value={f.tf_ci_low ?? ""} onChange={(e) => setF({ ...f, tf_ci_low: num(e.target.value) })} /></div>
            <div className="space-y-1"><Label htmlFor="tr-hi">95% CI high</Label><Input id="tr-hi" type="number" step="0.1" value={f.tf_ci_high ?? ""} onChange={(e) => setF({ ...f, tf_ci_high: num(e.target.value) })} /></div>
          </div>
          <div className="space-y-1"><Label htmlFor="tr-tt">TT prevalence, ages 15+ (%)</Label><Input id="tr-tt" type="number" step="0.01" min={0} max={100} value={f.tt_prevalence ?? ""} onChange={(e) => setF({ ...f, tt_prevalence: num(e.target.value) })} /></div>
          <div className="space-y-1"><Label htmlFor="tr-rounds">Actual MDA rounds since previous TF survey</Label><Input id="tr-rounds" type="number" inputMode="numeric" min={0} max={30} step={1} placeholder="Unknown" value={f.mda_rounds_since ?? ""} onChange={(e) => setF({ ...f, mda_rounds_since: num(e.target.value) })} /><p className="text-[10px] text-muted-foreground">Blank = Unknown; 0 = no rounds delivered. No schedule-based value is inferred.</p></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="tr-src">Source</Label><Input id="tr-src" value={f.source ?? ""} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="e.g. Tropical Data impact survey report, FMoH 2025" /></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor="tr-notes">Notes</Label><Textarea id="tr-notes" rows={2} value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        </div>
        {err && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { setErr(null); save.mutate(); }} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save survey"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LgaDetail({ l }: { l: LgaFindings }) {
  const tf = l.lastTf?.tf_prevalence ?? null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border p-4">
        <h4 className="text-sm font-semibold">Facial cleanliness & hygiene — children 1–9 years</h4>
        <p className="text-[11px] text-muted-foreground">{l.childrenObserved.toLocaleString()} children observed in {l.households.toLocaleString()} interviewed households ({l.childrenReported.toLocaleString()} children reported).</p>
        <Meter label="Clean face (no ocular & nasal discharge)" value={l.cleanFace.pct} target={80} sub={ci(l.cleanFace)} />
        <Meter label="No eye discharge" value={l.eye.pct} target={80} />
        <Meter label="No nasal discharge" value={l.nasal.pct} target={80} />
        <Meter label="No flies on face" value={l.noFlies.pct} target={90} />
        <Meter label="Clean hands" value={l.hands.pct} target={70} />
        <Meter label="Clean, short nails" value={l.nails.pct} target={70} />
        <Meter label="Clean clothes" value={l.clothes.pct} target={70} />
        <Meter label="Swallowed all medicine offered (coverage)" value={l.coverage.pct} target={COVERAGE_TARGET} sub={ci(l.coverage)} />
        <Meter label="Households practising open defecation" value={l.openDefecation.pct} target={10} invert />
        <Meter label="Households using unimproved water" value={l.unimprovedWater.pct} target={20} invert />
      </div>
      <div className="space-y-3">
        <div className="rounded-xl border p-4">
          <h4 className="text-sm font-semibold">Likely drivers of transmission</h4>
          {l.drivers.length ? (
            <ol className="mt-2 space-y-2">
              {l.drivers.map((d, i) => (
                <li key={d.id} className="rounded-lg border-l-4 border-rose-500 bg-muted/40 p-2">
                  <p className="text-xs font-semibold">{i + 1}. {d.label} <span className="font-normal text-muted-foreground">· benchmark {d.benchmark}</span></p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{d.explanation}</p>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-xs text-muted-foreground">No SAFE indicator falls below its benchmark in the data recorded for this LGA.</p>}
        </div>
        <div className="rounded-xl border p-4">
          <h4 className="text-sm font-semibold">TF / TT outlook</h4>
          {tf != null ? (
            <>
              <p className="mt-1 text-[11px] text-muted-foreground">Last TF {tf}% ({l.lastTf!.survey_year}, {SURVEY_TYPES[l.lastTf!.survey_type] ?? l.lastTf!.survey_type}{l.lastTf!.tf_ci_low != null ? `, 95% CI ${l.lastTf!.tf_ci_low}–${l.lastTf!.tf_ci_high}%` : ""}). WHO schedule: {whoRounds(tf)} round(s) before the next survey.</p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr><th className="text-left">After round</th><th className="text-left">Year</th><th className="text-right">Expected TF</th><th className="text-right">Plausible range</th><th className="text-left">Below 5%?</th></tr></thead>
                  <tbody>{l.forecast.map((p) => (
                    <tr key={p.round}><td>{p.round}</td><td>{p.year}</td><td className="text-right tabular-nums font-semibold">{p.tf.toFixed(1)}%</td><td className="text-right tabular-nums">{p.low.toFixed(1)}–{p.high.toFixed(1)}%</td><td>{p.belowThreshold ? "Yes, confidently" : p.tf < TF_THRESHOLD ? "Likely" : "Not yet"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">{l.epsilon.source === "recorded" ? "Observed trend, actual recorded rounds. " : "Planning prior; no usable actual-round calibration. "}</span>{l.epsilon.basis} Uses this LGA's observed coverage ({pct(l.coverage)}) and clean-face level ({pct(l.cleanFace)}).</p>
            </>
          ) : l.indicativeTf ? (
            <p className="mt-1 text-xs leading-relaxed">No TF survey recorded. <strong>Indicative TF ≈ {l.indicativeTf.value.toFixed(1)}%</strong> (plausible {l.indicativeTf.low.toFixed(1)}–{l.indicativeTf.high.toFixed(1)}%), modelled from an endemic prior of 9% adjusted for observed face cleanliness and coverage. This is a planning signal, not a measured prevalence.</p>
          ) : <p className="mt-1 text-xs text-muted-foreground">No TF survey and no child observations yet: risk cannot be estimated for this LGA.</p>}
          {l.trend && <p className="mt-2 text-[11px]"><TrendingDown className="mr-1 inline h-3.5 w-3.5" />Historical TF trend: {l.trend.annualChange.toFixed(1)}% per year — {l.trend.basis}.</p>}
          {l.ttForecast && <p className="mt-2 text-[11px]">TT projected for {l.ttForecast.year}: <strong className={tone(l.ttForecast.value, TT_THRESHOLD, false)}>{l.ttForecast.value.toFixed(2)}%</strong> (threshold 0.2%). {l.ttForecast.basis}</p>}
          <p className="mt-3 rounded-md bg-primary/5 p-2 text-[11px] leading-relaxed"><strong>Recommended action: </strong>{l.action}</p>
        </div>
      </div>
    </div>
  );
}

const TONE: Record<string, string> = {
  critical: "border-l-rose-500 bg-rose-50/60 dark:bg-rose-950/20",
  warning: "border-l-amber-500 bg-amber-50/60 dark:bg-amber-950/20",
  positive: "border-l-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/20",
  info: "border-l-sky-500 bg-sky-50/60 dark:bg-sky-950/20",
};

export default function TrachomaAnalysis({ respondents, parents = [] }: { respondents: RespondentRow[]; parents?: Record<string, unknown>[] | undefined }) {
  const surveysQ = useQuery({
    queryKey: ["trachoma-lga-surveys"],
    staleTime: 60_000,
    // Surveys recorded elsewhere reach the calibration within about a minute; unchanged results keep
    // their identity (structural sharing), so an idle re-read triggers no recalculation.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const out: TrachomaSurvey[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("trachoma_lga_surveys").select("id,state,lga,survey_year,survey_type,tf_prevalence,tf_ci_low,tf_ci_high,tt_prevalence,mda_rounds_since,source,notes").order("survey_year").order("id").range(from, from + 999);
        if (error) throw error;
        out.push(...(data as TrachomaSurvey[]).map((r) => ({ ...r, tf_prevalence: r.tf_prevalence == null ? null : Number(r.tf_prevalence), tt_prevalence: r.tt_prevalence == null ? null : Number(r.tt_prevalence), tf_ci_low: r.tf_ci_low == null ? null : Number(r.tf_ci_low), tf_ci_high: r.tf_ci_high == null ? null : Number(r.tf_ci_high) })));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });
  const isAdmin = useIsAdmin().data === true;
  const showModel = canViewTrachomaModel(useAuth());
  const qc = useQueryClient();
  // Location scope: surveys outside the viewer's granted State / LGA never show.
  const { lens: scope } = useContext(MdaLensBoundaryContext);
  const surveys = useMemo(() => {
    const all = surveysQ.data ?? [];
    if (!scope) return all;
    const geo = { states: scope.states, lgas: scope.lgas };
    return all.filter((s) => rowInLensScope(geo, s.state, s.lga));
  }, [surveysQ.data, scope]);
  const analysis = useMemo(() => analyseTrachoma(respondents, surveys, resolveChecklistValue), [respondents, surveys]);
  // Model-side work is skipped entirely for viewers who cannot see it.
  const readiness = useMemo(() => (showModel ? supervisionByLga(parents, resolveChecklistValue) : new Map()), [parents, showModel]);
  const insights = useMemo(() => (showModel ? trachomaInsights(analysis, readiness) : []), [analysis, readiness, showModel]);
  const statusCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!showModel) return [];
    for (const l of analysis.lgas) { const k = eliminationStatus(l); m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()];
  }, [analysis, showModel]);
  const feed = useMemo(() => {
    let visits = 0, latest: string | null = null;
    if (!showModel) return { visits, latest };
    for (const p of parents) {
      if (!isTrachomaCampaign(resolveChecklistValue("MDA_Campaign_Type", p["MDA_Campaign_Type"]) || p["MDA_Campaign_Type"])) continue;
      visits++;
      const t = String(p["_submission_time"] ?? "");
      if (t && (!latest || t > latest)) latest = t;
    }
    return { visits, latest };
  }, [parents, showModel]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<TrachomaSurvey | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [roundsOpen, setRoundsOpen] = useState(false);
  const roundsMissing = useMemo(() => { const iv = surveyIntervals(surveys); return { total: iv.length, missing: iv.filter((p) => p.recorded == null).length }; }, [surveys]);
  const pager = usePagedRows(analysis.lgas, 25);
  const areas = analysis.lgas.map((l) => ({ state: l.state, lga: l.lga }));
  const sel = analysis.lgas.find((l) => l.key === selected) ?? null;
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("trachoma_lga_surveys").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Not removed — administrator access is required.");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); toast.success("Survey removed"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const t = analysis.totals;
  const surveyedInScope = new Set(analysis.lgas.flatMap((l) => l.surveys.map((s) => s.id)));

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-base"><Eye className="h-4 w-4 text-primary" /> {showModel ? "Trachoma elimination analysis — Facial cleanliness (children 1–9) & TF/TT outlook by LGA" : "Trachoma — household risk factors for unclean faces & recorded TF/TT surveys"}</CardTitle>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">{!showModel ? "Household risk factors for unclean faces among children 1–9 years in Trachoma campaigns, singly and combined, alongside the TF and TT surveys recorded for each LGA." : <>Applies WHO SAFE-strategy indicators to households interviewed in Trachoma campaigns: clean faces, flies, hygiene, sanitation, water and azithromycin coverage, combined with recorded TF and TT surveys to identify drivers and project prevalence.</>}</p>
          </div>
          {isAdmin && <div className="flex flex-wrap gap-2">
            {roundsMissing.total > 0 && <Button size="sm" variant="outline" onClick={() => setRoundsOpen(true)}><ListOrdered className="mr-1 h-4 w-4" /> MDA rounds{roundsMissing.missing ? ` (${roundsMissing.missing} unknown)` : ""}</Button>}
            <Button size="sm" variant="outline" onClick={() => setUploadOpen(true)}><Upload className="mr-1 h-4 w-4" /> Upload survey file</Button>
            <Button size="sm" onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus className="mr-1 h-4 w-4" /> Record TF/TT survey</Button>
          </div>}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {showModel && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile label="Households (Trachoma)" value={t.households.toLocaleString()} sub={`${t.lgas} LGA(s)`} />
          <Tile label="Children 1–9 observed" value={t.childrenObserved.toLocaleString()} sub={t.households > 0 && !t.childrenObserved ? "Not collected in these submissions" : undefined} />
          <Tile label="Clean faces" value={pct(t.cleanFace)} sub={ci(t.cleanFace) || "No observations yet"} />
          <Tile label="No flies on face" value={pct(t.noFlies)} sub={ci(t.noFlies)} />
          <Tile label="Swallowed all medicine offered" value={pct(t.coverage)} sub={`Target ≥ ${COVERAGE_TARGET}% · partial doses not counted`} />
          <Tile label="LGAs with TF survey" value={`${t.measuredLgas} / ${t.lgas}`} sub={t.measuredLgas < t.lgas ? (t.childrenObserved ? "Others use modelled estimates" : "Others have no TF estimate yet") : "All measured"} />
        </div>

        <section aria-labelledby="tr-deepdive" className="space-y-3 rounded-xl border p-4">
          <div>
            <h4 id="tr-deepdive" className="text-sm font-semibold">Deep-dive: what the data say against WHO thresholds (TF &lt; 5%, TT &lt; 0.2%)</h4>
            <p className="mt-1 text-[11px] text-muted-foreground">Combines recorded TF/TT surveys, forecasts, household facial-cleanliness and WASH observations, coverage, and supervision readiness (CDD training, inventory, registers, dose poles, SAEs) for every Trachoma LGA in the current filters.</p>
          </div>
          {statusCounts.length > 0 && (
            <div className="flex flex-wrap gap-2">{statusCounts.map(([k, c]) => <Badge key={k} variant="outline" className="text-[10px]">{STATUS_LABEL[k as keyof typeof STATUS_LABEL]}: {c}</Badge>)}</div>
          )}
          {insights.length ? (
            <ul className="grid gap-3 lg:grid-cols-2">
              {insights.map((i) => (
                <li key={i.id} className={`rounded-lg border border-l-4 p-3 ${TONE[i.tone]}`}>
                  <p className="text-xs font-semibold text-foreground">{i.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-foreground/90">{i.finding}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground"><strong className="text-foreground">Implication: </strong>{i.implication}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-muted-foreground">No Trachoma households in the current filters yet.</p>}
        </section>
        </>}

        {surveysQ.isError && <p role="alert" className="rounded-md border border-amber-400/50 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">Recorded TF/TT surveys could not be loaded, {showModel ? "so every LGA is shown with modelled estimates." : "so the survey table below is empty."} <button className="underline" onClick={() => surveysQ.refetch()}>Retry</button></p>}

        {showModel && <>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[920px] text-xs">
            <thead>
              <tr>
                <th className="text-left">State / LGA</th><th className="text-right">Households</th><th className="text-right">Children observed</th>
                <th className="text-right">Clean face</th><th className="text-right">Flies on face</th><th className="text-right">Coverage</th>
                <th className="text-right">Last TF</th><th className="text-right">TF after next round</th><th className="text-right">Last TT</th><th className="text-left">Leading driver</th>
              </tr>
            </thead>
            <tbody>
              {pager.pageRows.map((l) => {
                const tf = l.lastTf?.tf_prevalence ?? null;
                return (
                  <tr key={l.key} className={`cursor-pointer ${selected === l.key ? "bg-primary/10" : "hover:bg-muted/50"}`} onClick={() => setSelected(selected === l.key ? null : l.key)} aria-selected={selected === l.key}>
                    <td><span className="font-semibold">{l.lga}</span><span className="block text-[10px] text-muted-foreground">{l.state}</span></td>
                    <td className="text-right tabular-nums">{l.households.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{l.childrenObserved.toLocaleString()}</td>
                    <td className={`text-right tabular-nums ${tone(l.cleanFace.pct, 80)}`}>{pct(l.cleanFace)}</td>
                    <td className={`text-right tabular-nums ${tone(l.noFlies.pct == null ? null : 100 - l.noFlies.pct, 10, false)}`}>{l.noFlies.pct == null ? "—" : `${(100 - l.noFlies.pct).toFixed(0)}%`}</td>
                    <td className={`text-right tabular-nums ${tone(l.coverage.pct, COVERAGE_TARGET)}`}>{pct(l.coverage)}</td>
                    <td className="text-right tabular-nums">{tf != null ? <span className={tone(tf, TF_THRESHOLD - 0.001, false)}>{tf}% <span className="text-[10px] text-muted-foreground">({l.lastTf!.survey_year})</span></span> : l.indicativeTf ? <span className="italic text-muted-foreground" title="Modelled, not measured">≈{l.indicativeTf.value.toFixed(1)}%*</span> : "—"}</td>
                    <td className="text-right tabular-nums">{l.forecast[0] ? `${l.forecast[0].tf.toFixed(1)}%` : "—"}</td>
                    <td className="text-right tabular-nums">{l.lastTt?.tt_prevalence != null ? <span className={tone(l.lastTt.tt_prevalence, TT_THRESHOLD, false)}>{l.lastTt.tt_prevalence}%</span> : "—"}</td>
                    <td>{l.drivers[0] ? <Badge variant="outline" className="whitespace-normal text-[10px]">{l.drivers[0].label}</Badge> : <span className="text-muted-foreground">None flagged</span>}</td>
                  </tr>
                );
              })}
              {!analysis.lgas.length && <tr><td colSpan={10} className="py-6 text-center text-muted-foreground">No household interviews from Trachoma campaigns in the current filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <TablePagination page={pager.page} pageSize={pager.pageSize} total={analysis.lgas.length} onPage={pager.setPage} />
        <p className="text-[10px] text-muted-foreground">* Modelled indicative TF where no survey is recorded. Select an LGA to see its drivers, forecast and WHO action.</p>

        {sel && <LgaDetail l={sel} />}

        {analysis.lgas.length > 0 && (
          <Suspense fallback={<div className="h-40 animate-pulse rounded-xl border bg-muted/40" />}>
            <TrachomaTransmissionModel lgas={analysis.lgas} selectedKey={selected} onSelect={setSelected} submissions={feed.visits} latestSubmission={feed.latest} />
          </Suspense>
        )}
        </>}

        <div className="rounded-xl border p-4">
          <h4 className="flex items-center gap-2 text-sm font-semibold"><FlaskConical className="h-4 w-4 text-primary" /> Household risk factors for unclean faces (all Trachoma LGAs)</h4>
          <p className="mt-1 text-[11px] text-muted-foreground">Prevalence ratio (PR) of children with ocular or nasal discharge in exposed vs unexposed households, with 95% CI and population attributable fraction (PAF). Associations are cross-sectional and not proof of cause.</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[620px] text-xs">
              <thead><tr><th className="text-left">Exposure</th><th className="text-right">Households assessed</th><th className="text-right">Exposed</th><th className="text-right">PR (95% CI)</th><th className="text-right">PAF</th></tr></thead>
              <tbody>{analysis.associations.map((a) => (
                <tr key={a.factor}>
                  <td>{a.factor}</td><td className="text-right tabular-nums">{a.households.toLocaleString()}</td>
                  <td className="text-right tabular-nums">{a.exposedPct == null ? "—" : `${a.exposedPct.toFixed(0)}%`}</td>
                  <td className="text-right tabular-nums">{a.prevalenceRatio == null ? "Insufficient data" : <span className={a.low! > 1 ? "font-semibold text-rose-700 dark:text-rose-400" : ""}>{a.prevalenceRatio.toFixed(2)} ({a.low!.toFixed(2)}–{a.high!.toFixed(2)})</span>}</td>
                  <td className="text-right tabular-nums">{a.paf == null ? "—" : `${a.paf.toFixed(0)}%`}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Suspense fallback={<div className="mt-4 h-52 animate-pulse rounded-xl border bg-muted/40" />}>
            <TrachomaJointRiskSimulation associations={analysis.associations} riskHouseholds={analysis.riskHouseholds} />
          </Suspense>
        </div>

        <div className="rounded-xl border p-4">
          <h4 className="text-sm font-semibold">Recorded TF / TT surveys ({surveys.filter((s) => surveyedInScope.has(s.id)).length} in scope, {surveys.length} total)</h4>
          {!surveys.length ? <p className="mt-1 text-xs text-muted-foreground">{isAdmin ? "No surveys recorded yet. Use “Upload survey file” for a results spreadsheet or “Record TF/TT survey” to add baseline, impact or surveillance results one at a time." : "No surveys recorded yet. An administrator can add them."}</p> : (
            <div className="mt-2 max-h-72 overflow-auto">
              <table className="w-full min-w-[760px] text-xs">
                <thead><tr><th className="text-left">State / LGA</th><th className="text-left">Year · type</th><th className="text-right">TF 1–9</th><th className="text-right">TT 15+</th><th className="text-right">Actual rounds since previous TF</th><th className="text-left">Source</th>{isAdmin && <th className="sr-only">Actions</th>}</tr></thead>
                <tbody>{[...surveys].reverse().map((s) => (
                  <tr key={s.id}>
                    <td>{s.lga} <span className="text-muted-foreground">· {s.state}</span></td>
                    <td>{s.survey_year} · {SURVEY_TYPES[s.survey_type] ?? s.survey_type}</td>
                    <td className="text-right tabular-nums">{s.tf_prevalence != null ? `${s.tf_prevalence}%` : "—"}</td>
                    <td className="text-right tabular-nums">{s.tt_prevalence != null ? `${s.tt_prevalence}%` : "—"}</td>
                    <td className="text-right tabular-nums">{s.tf_prevalence == null ? "—" : s.mda_rounds_since == null ? <span className="font-medium text-amber-700 dark:text-amber-400">Unknown</span> : s.mda_rounds_since}</td>
                    <td className="max-w-[220px] truncate" title={s.source ?? ""}>{s.source || "—"}</td>
                    {isAdmin && <td className="whitespace-nowrap text-right">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Edit ${s.lga} ${s.survey_year}`} onClick={() => { setEditing(s); setDialogOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Remove ${s.lga} ${s.survey_year}`} onClick={() => { if (window.confirm(`Remove the ${s.survey_year} survey for ${s.lga}?`)) del.mutate(s.id!); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>

        <details className="rounded-xl border bg-muted/30 p-4 text-[11px] leading-relaxed text-muted-foreground">
          <summary className="cursor-pointer text-xs font-semibold text-foreground"><Info className="mr-1 inline h-3.5 w-3.5" /> Methods, thresholds and limitations</summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Only households in submissions whose MDA Campaign Type is Trachoma are analysed; the LGA is the evaluation unit.</li>
            <li>Clean face = no ocular and no nasal discharge at the visit. Proportions use household-cluster ratio estimates with 95% confidence intervals.</li>
            {showModel && <>
            <li>WHO thresholds: TF &lt; 5% in children 1–9 years and TT &lt; 0.2% in people aged 15+ (elimination as a public-health problem). Rounds before re-survey: TF 5–9.9% → 1, 10–29.9% → 3, 30–49.9% → 5, ≥ 50% → 7; azithromycin coverage target ≥ 80%.</li>
            <li>Forecast: TF after each round = previous TF × (1 − ε × coverage × face-hygiene factor). ε is calibrated from the LGA's own consecutive surveys only when the actual MDA rounds between them are recorded. Blank counts remain explicitly Unknown: WHO-recommended rounds are shown for reference but never substituted, and the observed change is not converted into a per-round effect. Without a usable recorded count, the 45% planning prior applies (range 30–60%). The face-hygiene factor ranges from 0.8 (no clean faces) to 1.2 (all clean).</li>
            <li>Transmission model: the S–I–A–D model in the section above is a separate, mechanistic projection calibrated to the same TF and fed by the same uptake, face and WASH estimates. The per-round forecast in the LGA detail is empirical; where the two disagree, the difference reflects rebound between rounds, which only the transmission model represents.</li>
            <li>Without a survey, an indicative TF is modelled from a 9% endemic prior adjusted by an odds ratio of 2.3 for unclean faces; it guides prioritisation only and never replaces a population-based prevalence survey.</li>
            </>}
            {!showModel && <li>WHO thresholds: TF &lt; 5% in children 1–9 years and TT &lt; 0.2% in people aged 15+ (elimination as a public-health problem).</li>}
            <li>Prevalence ratios compare households with and without each exposure; the combined table uses the observed overlap of exposures, so single-factor PAFs are never added together. Associations are cross-sectional and not proof of cause.</li>
            <li>Household interviews are a supervision sample, not a randomised prevalence survey; coverage is self-reported and counts only households that swallowed all medicine offered. TT changes only through surgery and case management.</li>
          </ul>
        </details>
      </CardContent>
      {roundsOpen && <Suspense fallback={null}><TrachomaRoundsEditor open onClose={() => setRoundsOpen(false)} surveys={surveys} /></Suspense>}
      {uploadOpen && <Suspense fallback={null}><TrachomaSurveyUpload open onClose={() => setUploadOpen(false)} existing={surveys} /></Suspense>}
      {dialogOpen && <SurveyDialog key={editing?.id ?? "new"} open onClose={() => setDialogOpen(false)} initial={editing} areas={areas} />}
    </Card>
  );
}
