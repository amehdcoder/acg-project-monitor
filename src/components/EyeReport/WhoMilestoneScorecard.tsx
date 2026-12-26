import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Download, Globe2, Target, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { MILESTONES, milestoneProgress, parseMilestones, type MilestoneObservation } from "@/lib/eyeReport/milestones";
import { type EyeReportRow } from "@/lib/eyeReport/definition";
import { routineMilestones } from "@/lib/eyeReport/routineMilestones";
import { surveyGeography } from "@/lib/eyeReport/milestoneWorkbook";
import SurveyEvidenceEntry from "./SurveyEvidenceEntry";
import WhoTargetSurveyForm from "./WhoTargetSurveyForm";
import { useSurveyEvidence } from "@/lib/eyeReport/useSurveyEvidence";
import { mergeSurveyEvidence } from "@/lib/eyeReport/surveyEvidence";
import { useAuth } from "@/hooks/useAuth";
import SurveyEvidenceManager from "./SurveyEvidenceManager";

export default function WhoMilestoneScorecard({ rows, geographyRows = rows, unavailable, projectId, userId, canReport }: { rows: EyeReportRow[]; geographyRows?: EyeReportRow[] | undefined; unavailable: boolean; projectId: string; userId: string; canReport: boolean }) {
  const [imported, setEvidence] = useState<MilestoneObservation[]>([]);
  const surveys = useSurveyEvidence(projectId, userId);
  const { role } = useAuth();
  const evidence = useMemo(() => mergeSurveyEvidence(surveys.rows, imported), [surveys.rows, imported]);
  const [state, setState] = useState("Jigawa");
  const [lga, setLga] = useState("State");
  const [error, setError] = useState("");
  const [download, setDownload] = useState<{ state: string; run: () => void } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const geography = useMemo(() => geographyRows.filter((r): r is EyeReportRow & { state: string } => !!r.state), [geographyRows]);
  const submittedPlaces = useMemo(() => surveyGeography(geography), [geography]);
  const states = [...new Set([...submittedPlaces.map(p => p.state), ...evidence.map(o => o.state)])].sort();
  const lgas = [...new Set([...(submittedPlaces.find(p => p.state === state)?.lgas ?? []), ...evidence.filter(o => o.state === state).map(o => o.lga)].filter(l => l && l !== "State"))].sort();
  useEffect(() => {
    if (!states.includes(state)) { setState(states[0] ?? ""); setLga("State"); }
    else if (lga !== "State" && !lgas.includes(lga)) setLga("State");
  }, [states.join("|"), lgas.join("|"), state, lga]);
  const scoped = evidence.filter((o)=>o.state===state && o.lga===lga);
  const output = useMemo(()=>routineMilestones(rows.filter((o)=>o.state===state && (lga==="State" || o.lga===lga))),[rows,state,lga]);
  const routine = {
    ecsc: `${output.cataract.toLocaleString()} cataract operations`,
    erec: `${output.glasses.toLocaleString()} glasses dispensed · ${output.lenses.toLocaleString()} lenses prescribed`,
    tt: `${output.tt.toLocaleString()} TT screening visits`,
    tf: "TF age 1–9 survey prevalence is not collected in daily reports",
    backlog: `${output.ttReferrals.toLocaleString()} TT referrals sent · resolution not verified`,
  };
  useEffect(() => {
    let active = true;
    setDownload(null);
    void import("@/lib/eyeReport/milestoneWorkbook").then(async ({ prepareSurveyWorkbook, downloadSurveyWorkbook }) => {
      const blob = await prepareSurveyWorkbook(state, geography);
      if (active) setDownload({ state, run: () => downloadSurveyWorkbook(blob, state) });
    }).catch(() => { if (active) setError("Could not prepare the Excel template. Reopen the dashboard to retry."); });
    return () => { active = false; };
  }, [state, geography]);
  return <section className="border-y border-eye-teal/25 bg-card py-5" aria-label="WHO 2030 Roadmap Milestone Scorecard">
    <div className="flex flex-wrap items-start justify-between gap-3 px-4">
      <div><p className="flex items-center gap-2 text-xs font-bold uppercase text-eye-teal"><Globe2 className="h-4 w-4"/>2030 · Global commitments</p><h2 className="mt-1 text-xl font-bold text-eye-deep">WHO 2030 Roadmap Milestone Scorecard</h2><p className="mt-1 text-xs text-muted-foreground">{state} · {lga === "State" ? "State-representative evidence" : `${lga} LGA`} · Population survey evidence</p></div>
      <div className="flex max-w-full flex-wrap gap-2">
        <select aria-label="Scorecard State" value={state} disabled={!states.length} onChange={(e)=>{setState(e.target.value);setLga("State");}} className="h-10 max-w-full rounded-md border bg-background px-2 text-sm">{!states.length && <option value="">No submissions yet</option>}{states.map((s)=><option key={s}>{s}</option>)}</select>
        <select aria-label="Scorecard LGA" value={lga} onChange={(e)=>setLga(e.target.value)} className="h-10 max-w-full rounded-md border bg-background px-2 text-sm"><option value="State">State estimate</option>{lgas.map((l)=><option key={l}>{l}</option>)}</select>
        <Button variant="outline" onClick={()=>file.current?.click()}><Upload className="mr-2 h-4 w-4"/>Import survey evidence</Button>
        {role === "super_admin" && <SurveyEvidenceManager rows={surveys.rows} projectId={projectId} userId={userId} onDeleted={ids => { surveys.remove(ids); void surveys.refresh(); }} />}
        {role === "super_admin" && imported.length > 0 && <Button variant="outline" onClick={() => setEvidence([])}>Clear session evidence</Button>}
      </div>
    </div>
    <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-4 border-l-4 border-eye-gold bg-eye-sky px-4 py-4">
      <div className="flex min-w-0 items-center gap-3"><Download className="h-8 w-8 shrink-0 text-eye-teal"/><div><h3 className="text-base font-bold text-eye-deep">State survey evidence · Excel template</h3><p className="mt-1 text-xs text-muted-foreground">{state} · WHO 2030 roadmap · Target reference · Survey entry sheets</p></div></div>
      <Button aria-label="Download survey template" disabled={!download || download.state !== state} onClick={()=>download?.run()} className="bg-eye-teal text-primary-foreground hover:bg-eye-teal/90"><Download className="mr-2 h-4 w-4"/>{download?.state === state ? "Download Excel template (.xlsx)" : "Preparing Excel template…"}</Button>
      <SurveyEvidenceEntry key={submittedPlaces.map(p => p.state + p.lgas.join(",")).join("|")} geography={geography} initialState={state} onApply={observations => { setEvidence(observations); setState(observations[0]!.state); setLga(observations[0]!.lga); setError(""); }} />
    </div>
    <input ref={file} type="file" accept=".json,.xlsx" className="hidden" aria-label="WHO survey evidence" onChange={async(e)=>{
      const f=e.target.files?.[0]; if(!f)return;
      try {
        if(f.size>2*1024*1024)throw new Error("Survey file must be smaller than 2 MB.");
        let observations: MilestoneObservation[];
        if (f.name.toLowerCase().endsWith(".xlsx")) {
          const { readSurveyWorkbook } = await import("@/lib/eyeReport/milestoneWorkbook"); observations = await readSurveyWorkbook(await f.arrayBuffer());
        } else { const raw=JSON.parse(await f.text()); observations = parseMilestones(Array.isArray(raw)?raw:raw.observations); }
        setEvidence(observations); setState(observations[0]!.state); setLga(observations[0]!.lga); setError("");
      } catch(err){setError(err instanceof Error?err.message:"Could not read survey evidence.");} e.target.value="";
    }}/>
    {error&&<p role="alert" className="px-4 pt-3 text-sm text-destructive">{error}</p>}
    {surveys.unavailable && <p role="alert" className="px-4 pt-3 text-sm text-destructive">Saved survey evidence could not be loaded. Reconnect to check previously saved surveys.</p>}
    <p className="px-4 pt-3 text-xs text-eye-teal">{surveys.rows.length} saved survey observations{surveys.fromCache ? " · Saved copy — awaiting connection" : " · Shared project evidence"}</p>
    <div className="mt-4 grid gap-3 px-4 sm:grid-cols-2 xl:grid-cols-3">{MILESTONES.map((m)=>{
      const p=milestoneProgress(m.key,scoped);
      const cls=p?.forecast==="On track"||p?.reached?"text-eye-teal bg-eye-mint":"text-eye-ink bg-eye-gold/15";
      const accent = m.key === "ecsc" ? "border-t-eye-teal" : m.key === "erec" ? "border-t-eye-violet" : m.key === "tt" ? "border-t-eye-orange" : m.key === "tf" ? "border-t-eye-blue" : "border-t-eye-gold";
      return <article key={m.key} className={`flex min-w-0 flex-col rounded-lg border border-eye-blue/20 border-t-4 p-4 ${accent}`}>
        <div className="flex items-start justify-between gap-2"><Target className="h-5 w-5 shrink-0 text-eye-teal"/><span className={`rounded px-2 py-1 text-[11px] font-semibold ${cls}`}>{p?.forecast??"Evidence needed"}</span></div>
        <h3 className="mt-3 text-sm font-bold text-eye-deep">{m.title}</h3><p className="mt-1 min-h-12 text-xs text-muted-foreground">{m.detail}</p>
        <div className="mt-3 border-l-2 border-eye-teal bg-eye-sky p-2 text-xs"><p className="font-semibold text-eye-deep">Daily report evidence</p><p className="mt-1 text-eye-ink">{unavailable ? "Reports unavailable" : routine[m.key]}</p></div>
        <div className="mt-4 flex items-baseline justify-between gap-2"><p className="text-2xl font-bold tabular-nums text-eye-deep">{p?`${p.last.value.toLocaleString()}${m.key==="backlog"?"":"%"}`:"—"}</p><span className="text-xs font-semibold text-eye-teal">{p?`${p.completion.toFixed(1)}% complete`:"Not measurable"}</span></div>
        <Progress aria-label={`${m.title} milestone completion`} value={p?.completion??0} className="mt-2 h-2"/>
        <p className="mt-2 text-xs text-muted-foreground">{p?`Baseline ${p.last.baseline}${m.key==="backlog"?" people":"%"} · ${p.last.baseline_date} · Latest ${p.last.date}`:"Requires a dated survey baseline and matched population denominator; routine counts are not coverage."}</p>
        <div className="mt-3 flex gap-2 border-t pt-3 text-xs"><CalendarClock className="h-4 w-4 shrink-0 text-eye-blue"/><span>{p?.crossing?`Trend-based threshold: ${p.crossing} · ${p.annualChange?.toFixed(2)} ${m.key==="backlog"?"people":"pp"}/year`:p?.reached?"Threshold observed; not elimination certification.":"2030 forecast unavailable: ≥3 recent observations spanning ≥180 days required."}</span></div>
        {p&&<p className="mt-2 break-words text-[11px] text-muted-foreground">Evidence: {p.last.source}</p>}
        {canReport && <WhoTargetSurveyForm indicator={m.key} projectId={projectId} userId={userId} geography={geography} initialState={state} initialLga={lga} saved={surveys.rows} onSaved={row => { setState(row.state); setLga(row.lga); void surveys.refresh(); }} />}
        <a href={m.source} target="_blank" rel="noreferrer" className="mt-auto pt-3 text-xs font-semibold text-eye-blue underline">WHO target definition ↗</a>
      </article>;
    })}</div>
    <div className="mx-4 mt-4 border-l-4 border-eye-teal bg-eye-mint p-4" aria-label="Recorded cataract follow-up outcomes">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-bold text-eye-deep">Recorded cataract follow-up outcomes · ≥4 weeks</h3><span className="text-2xl font-bold text-eye-teal">{unavailable || output.goodFollowup === null ? "—" : `${output.goodFollowup.toFixed(1)}% good`}</span></div>
      <Progress value={unavailable ? 0 : output.goodFollowup ?? 0} className="mt-3 h-2" aria-label="Good recorded follow-up outcomes"/>
      <p className="mt-2 text-xs text-eye-ink">{unavailable ? "Reports unavailable" : `${output.goodCount} good / ${output.measuredFollowup} measured presenting outcomes · ${output.poorFollowup === null ? "Poor outcome share unavailable" : `${output.poorFollowup.toFixed(1)}% poor`} · ${output.reports} reports · ${output.facilities} facilities`}</p>
      <p className="mt-1 text-xs text-muted-foreground">Recorded outcomes only; not eCSC, population coverage, a matched patient cohort or a 2030 elimination forecast.</p>
    </div>
    <div className="mt-4 border-t px-4 pt-3 text-xs text-muted-foreground"><p className="font-semibold text-eye-deep">Routine service evidence · selected dashboard period</p><p className="mt-1">Daily report counts update with the dashboard. Population milestones require representative surveys; no coverage or backlog-clearance percentage is inferred from service counts.</p><p className="mt-2">Card surveys are saved to this project; offline saves await sync. Imported surveys remain in this session. Forecasts use a linear recent-survey trend, not a validated elimination model. WHO trachoma validation also requires sustained TF control and a system to identify and manage incident TT cases.</p></div>
  </section>;
}