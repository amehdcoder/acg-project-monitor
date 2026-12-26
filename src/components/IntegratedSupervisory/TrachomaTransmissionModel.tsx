import { Suspense, lazy, useMemo } from "react";
import { Activity } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TablePagination, usePagedRows } from "./tablePagination";
import { COVERAGE_TARGET, TF_THRESHOLD, type LgaFindings } from "@/lib/isc/trachomaAnalysis";
import { FE_TARGETS, MODEL, runTransmissionModel, type Scenario, type TransmissionResult } from "@/lib/isc/trachomaTransmissionModel";
import { ENSEMBLE, SURFACE } from "@/lib/isc/trachomaSimulationFigure";
import { GoverningEquations, ModelDiagram, StartingState } from "./TrachomaModelStructure";

const TrachomaSimulationFigure = lazy(() => import("./TrachomaSimulationFigure"));
const TrachomaHindcast = lazy(() => import("./TrachomaHindcast"));
const TrachomaCalibration = lazy(() => import("./TrachomaCalibration"));

const REFERENCES: { text: string; doi: string; use?: string | undefined }[] = [
  { text: "Pinsent A, Hollingsworth TD. Optimising sampling regimes and data collection to inform surveillance for trachoma control. PLoS Negl Trop Dis 2018;12(10):e0006531.", doi: "10.1371/journal.pntd.0006531", use: "model states and treatment efficacy" },
  { text: "Pinsent A, Gambhir M. Improving our forecasts for trachoma elimination: what else do we need to know? PLoS Negl Trop Dis 2017;11(2):e0005378.", doi: "10.1371/journal.pntd.0005378", use: "comparison and selection of the model structure" },
  { text: "Gambhir M, Basáñez M-G, Burton MJ, et al. The development of an age-structured model for trachoma transmission dynamics, pathogenesis and control. PLoS Negl Trop Dis 2009;3(6):e462.", doi: "10.1371/journal.pntd.0000462", use: "age-structured ladder-of-infection framework, not reproduced here" },
  { text: "Grassly NC, Ward ME, Ferris S, Mabey DC, Bailey RL. The natural history of trachoma infection and disease in a Gambian cohort with frequent follow-up. PLoS Negl Trop Dis 2008;2(12):e341.", doi: "10.1371/journal.pntd.0000341", use: "incubation about 2 weeks, infection 17 weeks, post-infection inflammation 5 weeks" },
  { text: "Liu F, Porco TC, Mkocha HA, et al. The efficacy of oral azithromycin in clearing ocular chlamydia: mathematical modeling from a community-randomized trachoma trial. Epidemics 2014;6:10–17.", doi: "10.1016/j.epidem.2013.12.001", use: "azithromycin efficacy" },
];

const COLOR: Record<Scenario["id"], string> = {
  none: "hsl(var(--muted-foreground))",
  observed: "hsl(var(--primary))",
  target: "hsl(160 64% 36%)",
};
const months = (week: number) => Math.round((week / 52) * 12);
const p1 = (v: number) => `${v.toFixed(1)}%`;
const roundsText = (n: number) => `${n} round${n === 1 ? "" : "s"}`;
const opt = (v: number | null, digits = 0) => (v == null ? "not observed" : `${v.toFixed(digits)}%`);

function Projection({ r }: { r: TransmissionResult }) {
  const W = 720, H = 260, L = 44, Rt = 12, T = 12, B = 34;
  const top = Math.max(TF_THRESHOLD * 1.4, ...r.scenarios.flatMap((s) => s.points.map((p) => p.tf)), ...r.band.map((b) => b.high)) * 1.08;
  const x = (w: number) => L + (w / r.horizonWeeks) * (W - L - Rt);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const path = (pts: { week: number; tf: number }[]) => pts.map((p, k) => `${k ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.tf).toFixed(1)}`).join("");
  const bandPath = `${r.band.map((b, k) => `${k ? "L" : "M"}${x(b.week).toFixed(1)},${y(b.high).toFixed(1)}`).join("")}${[...r.band].reverse().map((b) => `L${x(b.week).toFixed(1)},${y(b.low).toFixed(1)}`).join("")}Z`;
  const yTicks = Array.from({ length: 5 }, (_, k) => (top / 4) * k);
  const xTicks = Array.from({ length: Math.floor(r.horizonWeeks / 26) + 1 }, (_, k) => k * 26);
  return (
    <figure className="min-w-0 max-w-4xl">
      <div className="overflow-x-auto"><svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[520px]" role="img" aria-label={`Projected TF in ${r.lga} over ${months(r.horizonWeeks)} months under three scenarios`}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - Rt} y1={y(v)} y2={y(v)} stroke="hsl(var(--border))" strokeWidth={1} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize={10} fill="hsl(var(--muted-foreground))">{v.toFixed(v < 10 ? 1 : 0)}%</text>
          </g>
        ))}
        {xTicks.map((w) => <text key={w} x={x(w)} y={H - B + 14} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">{months(w)}</text>)}
        <text x={(L + W - Rt) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill="hsl(var(--muted-foreground))">Months from the current round</text>
        {r.roundWeeks.map((w, k) => (
          <g key={w}>
            <line x1={x(w)} x2={x(w)} y1={T} y2={H - B} stroke="hsl(var(--primary))" strokeOpacity={0.35} strokeDasharray="2 3" />
            <text x={x(w) + 3} y={H - B - 4} fontSize={9} fill="hsl(var(--muted-foreground))">R{k + 1}</text>
          </g>
        ))}
        <line x1={x(r.impactWeek)} x2={x(r.impactWeek)} y1={T} y2={H - B} stroke="hsl(var(--foreground))" strokeOpacity={0.45} />
        <text x={x(r.impactWeek) + 3} y={H - B - 14} fontSize={9} fill="hsl(var(--muted-foreground))">Impact survey</text>
        <line x1={L} x2={W - Rt} y1={y(TF_THRESHOLD)} y2={y(TF_THRESHOLD)} stroke="hsl(var(--destructive))" strokeDasharray="5 4" />
        <text x={W - Rt - 2} y={y(TF_THRESHOLD) - 4} textAnchor="end" fontSize={9} fill="hsl(var(--destructive))">WHO threshold 5%</text>
        <path d={bandPath} fill="hsl(var(--primary))" fillOpacity={0.1} />
        {r.scenarios.map((s) => <path key={s.id} d={path(s.points)} fill="none" stroke={COLOR[s.id]} strokeWidth={s.id === "none" ? 1.25 : 2} strokeDasharray={s.id === "none" ? "4 4" : undefined} strokeLinejoin="round" />)}
      </svg></div>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        {r.scenarios.map((s) => <span key={s.id} className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4" style={{ background: COLOR[s.id] }} />{s.label}</span>)}
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-4 bg-primary/10" />Range from uptake confidence limits and {MODEL.efficacyRange[0] * 100}–{MODEL.efficacyRange[1] * 100}% efficacy</span>
      </figcaption>
    </figure>
  );
}

export default function TrachomaTransmissionModel({ lgas, selectedKey, onSelect, submissions, latestSubmission }: {
  lgas: LgaFindings[]; selectedKey: string | null; onSelect: (key: string) => void; submissions: number; latestSubmission: string | null;
}) {
  const current = lgas.find((l) => l.key === selectedKey) ?? lgas[0] ?? null;
  const r = useMemo(() => (current ? runTransmissionModel(current) : null), [current]);
  const pager = usePagedRows(lgas, 10);
  const pageResults = useMemo(() => pager.pageRows.map((l) => (l.key === r?.key ? r : runTransmissionModel(l))), [pager.pageRows, r]);
  if (!current || !r) return null;

  const [, observed, target] = r.scenarios;
  const inp = r.inputs;
  const impactMonth = months(r.impactWeek);
  const basis = inp.tfBasis === "measured" ? `${inp.tfYear} survey` : inp.tfBasis === "modelled" ? "modelled, no survey recorded" : "reference value, no survey or child observations";
  const reading = inp.tf < TF_THRESHOLD
    ? `TF in ${r.lga} is ${p1(inp.tf)} (${basis}), already below the 5% threshold. The simulation puts it at ${p1(observed!.tfAtImpact)} six months after the current round. With R₀ at ${r.calibration.r0.toFixed(2)}, transmission is close to the point at which it no longer sustains itself, and the priority is to keep it there through F&E until the surveillance survey.`
    : observed!.tfAtImpact < TF_THRESHOLD
      ? `Starting from TF ${p1(inp.tf)} (${basis}), ${roundsText(r.rounds)} at ${inp.coverage.toFixed(0)}% uptake ${r.rounds === 1 ? "brings" : "bring"} projected TF to ${p1(observed!.tfAtImpact)} at the impact survey in month ${impactMonth}, below the 5% threshold.${observed!.reboundWeek != null ? ` If transmission conditions are unchanged, TF returns above 5% about ${months(observed!.reboundWeek - r.roundWeeks[r.roundWeeks.length - 1]!)} months after the final round.` : " TF remains below 5% to the end of the projection."}`
      : `Starting from TF ${p1(inp.tf)} (${basis}), ${roundsText(r.rounds)} at ${inp.coverage.toFixed(0)}% uptake ${r.rounds === 1 ? "leaves" : "leave"} projected TF at ${p1(observed!.tfAtImpact)} at the impact survey in month ${impactMonth}, above the 5% threshold. ${r.requiredCoverage != null ? `Uptake of at least ${Math.ceil(r.requiredCoverage)}% in every round would be needed to pass.` : "Uptake alone does not bring TF under 5% within the scheduled rounds."} With F&E targets met and uptake of ${target!.coverage.toFixed(0)}%, the projection is ${p1(target!.tfAtImpact)}.`;

  // Checks of the projection against this LGA's own record. They are shown with the result, not in the footnotes.
  const cautions: string[] = [];
  const tfHistory = current.surveys.filter((x) => x.tf_prevalence != null).sort((a, b) => a.survey_year - b.survey_year);
  const [earlier, latest] = tfHistory.slice(-2);
  if (latest && earlier!.tf_prevalence! < latest.tf_prevalence!) cautions.push(`Surveyed TF rose from ${p1(earlier!.tf_prevalence!)} in ${earlier!.survey_year} to ${p1(latest.tf_prevalence!)} in ${latest.survey_year}. ${r.history.carried ? `The projection therefore carries forward the transmission level fitted to that rise (R₀ ${r.calibration.r0.toFixed(2)}, which settles at TF ${p1(r.calibration.setPointTf)} untreated) in place of the level that would only sustain the latest survey. What caused the rise is not known, and the level may not persist.` : "The model assumes transmission conditions are stable and that infection is not brought in from outside the LGA. Its projection should be read as the best case."}`);
  const empirical = current.forecast[current.forecast.length - 1];
  if (empirical && inp.tfBasis === "measured" && empirical.tf >= TF_THRESHOLD !== observed!.tfAtImpact >= TF_THRESHOLD) cautions.push(`The two forecasts disagree. The survey-based forecast gives ${p1(empirical.tf)} after ${roundsText(empirical.round)} using the calibration basis stated in the TF/TT outlook; the transmission model gives ${p1(observed!.tfAtImpact)}. When the survey-based figure is less favourable, it is the safer planning basis.`);
  if (inp.coverageBasis === "observed" && inp.coverage >= 90) cautions.push(`Uptake of ${inp.coverage.toFixed(0)}% is what interviewed households reported during supervision. It is not a coverage survey, and the model's result depends heavily on it.`);
  if (inp.conditions.cleanFace == null && inp.conditions.flies == null) cautions.push("No child face observations have been received for this LGA, so the F&E scenario reflects latrine and water answers only.");

  const params: [string, string, string, string][] = [
    ["TF₀", "Starting TF prevalence (A + D)", p1(inp.tf), inp.tfBasis === "measured" ? `Recorded TF survey, ${inp.tfYear}` : inp.tfBasis === "modelled" ? "Modelled from checklist face and uptake observations" : "Reference value for an endemic unit (9%)"],
    ["β", "Transmission coefficient", `${r.calibration.beta.toFixed(3)} per week`, r.history.carried ? `Fitted to the ${r.history.fit!.intervals[r.history.fit!.intervals.length - 1]!.from.survey_year}–${inp.tfYear} surveys; ${((r.history.lift - 1) * 100).toFixed(1)}% above the level that sustains the starting TF` : "Solved so that the endemic equilibrium equals the starting TF, equation (10)"],
    ["R₀", "Basic reproduction number", r.calibration.r0.toFixed(2), r.history.carried ? `Follows from β; this level settles at TF ${p1(r.calibration.setPointTf)} untreated` : "Follows from β; equals 1 / S at equilibrium, equation (10)"],
    ["c", "Azithromycin uptake per round", `${inp.coverage.toFixed(0)}%`, inp.coverageBasis === "observed" ? `Checklist: households that swallowed all medicine offered (95% CI ${inp.coverageLow.toFixed(0)}–${inp.coverageHigh.toFixed(0)}%)` : `No uptake answers yet; WHO minimum of ${COVERAGE_TARGET}% assumed`],
    ["n", "Treatment rounds simulated", String(r.rounds), "WHO schedule for the starting TF band; the campaign under supervision is round 1"],
    ["p", "Children 1–9 with a clean face", opt(inp.conditions.cleanFace), "Checklist: child observation (no ocular or nasal discharge)"],
    ["f", "Children with flies on the face", opt(inp.conditions.flies), inp.conditions.flies == null && inp.conditions.openDefecation != null ? "Not observed; open defecation used in its place" : "Checklist: child observation"],
    ["o", "Households practising open defecation", opt(inp.conditions.openDefecation), "Checklist: household latrine question"],
    ["w", "Households on unimproved water", opt(inp.conditions.unimprovedWater), "Checklist: household water-source question"],
    ["m / m*", "Transmission relative to F&E targets", inp.hasHygieneData ? `${(1 / r.betaRatioTarget).toFixed(2)} ×` : "1.00 ×", inp.hasHygieneData ? `Face ${r.modifier.face.toFixed(2)} × environment ${r.modifier.environment.toFixed(2)}, against ${FE_TARGETS.cleanFace}% clean faces, ${FE_TARGETS.flies}% flies, ${FE_TARGETS.openDefecation}% open defecation, ${FE_TARGETS.unimprovedWater}% unimproved water` : "No hygiene or WASH observations; F&E scenario equals the uptake scenario"],
    ["θ", "Relative infectiousness of a child with discharge", String(MODEL.uncleanInfectiousness), "Fixed; working assumption awaiting programme confirmation"],
    ["φf, φw", "Added transmission at 100% flies on faces, 100% unimproved water", `${MODEL.flyWeight}, ${MODEL.waterWeight}`, "Fixed; working assumptions awaiting programme confirmation"],
    ["1/σ, 1/γ, 1/ρ", "Incubation, infection, residual TF", `${MODEL.incubationWeeks}, ${MODEL.infectionWeeks}, ${MODEL.residualDiseaseWeeks} weeks`, "Fixed; medians from a Gambian cohort examined every two weeks (Grassly et al. 2008), applied as average durations"],
    ["1/μ", "Time spent in the 1–9 age group", `${MODEL.cohortYears} years`, "Fixed by the age band surveyed for TF"],
    ["e", "Azithromycin efficacy per dose", `${MODEL.efficacy * 100}%`, `Fixed; value used by Pinsent & Hollingsworth 2018 from Liu et al. 2014. ${MODEL.efficacyRange[0] * 100}–${MODEL.efficacyRange[1] * 100}% in the sensitivity range`],
  ];

  return (
    <section aria-labelledby="tr-model" className="space-y-5 rounded-xl border p-4 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_th]:px-2 [&_th]:py-1">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 id="tr-model" className="flex items-center gap-2 text-sm font-semibold"><Activity className="h-4 w-4 text-primary" /> Transmission model: projected TF under treatment and F&E scenarios</h4>
          <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-muted-foreground">A four-compartment model of ocular <em>Chlamydia trachomatis</em> infection in children aged 1–9 years, fitted separately to each LGA. Starting prevalence comes from the most recent TF survey where one is recorded; treatment and transmission parameters come from the household interviews in the current filters.</p>
        </div>
        <div className="w-full sm:w-64">
          <Select value={current.key} onValueChange={onSelect}>
            <SelectTrigger aria-label="Area simulated" className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{lgas.map((l) => <SelectItem key={l.key} value={l.key}>{l.lga} · {l.state}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      <p className="rounded-md bg-primary/5 p-3 text-xs leading-relaxed">{reading}</p>
      {cautions.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed" role="note" aria-label="Cautions for this projection">
          <p className="font-semibold">Read this projection with the following in mind</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">{cautions.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Model structure</h5>
        <figure className="min-w-0">
          <div className="overflow-x-auto"><ModelDiagram r={r} /></div>
          <figcaption className="mt-1 max-w-4xl text-[11px] leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Structure of the transmission model for {r.lga}.</span> Children aged 1–9 move from susceptible (S) through incubating infection (I) and infection with TF (A) to TF that persists after the infection has cleared (D), and back to S. Infection is acquired at rate λ, which rises with the share of children in I and A. Each azithromycin round moves a fraction c × e of children in I to S and of children in A to D. Facial cleanliness, flies or sanitation, and water supply act on the transmission coefficient β. Children leave every state at rate μ as they pass the age of nine and are replaced by susceptible children.</figcaption>
        </figure>
        <StartingState r={r} />
      </div>

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Governing equations</h5>
        <GoverningEquations />
      </div>

      <div>
        <h5 className="text-xs font-semibold">Parameters for {r.lga} and where each comes from</h5>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[700px] text-xs">
            <thead><tr><th className="text-left">Symbol</th><th className="text-left">Parameter</th><th className="text-right">Value</th><th className="text-left">Source</th></tr></thead>
            <tbody>{params.map(([symbol, name, value, source]) => <tr key={name}><td className="whitespace-nowrap italic" style={{ fontFamily: "'Cambria Math', 'Times New Roman', serif" }}>{symbol}</td><td>{name}</td><td className="whitespace-nowrap text-right tabular-nums font-semibold">{value}</td><td className="text-muted-foreground">{source}</td></tr>)}</tbody>
          </table>
        </div>
      </div>

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Projection for {r.lga}</h5>
        <Projection r={r} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <thead><tr><th className="text-left">Scenario</th><th className="text-right">Uptake</th><th className="text-right">12 mo</th><th className="text-right">24 mo</th><th className="text-right">36 mo</th><th className="text-right">At impact survey</th><th className="text-right">First below 5%</th></tr></thead>
            <tbody>{r.scenarios.map((s) => (
              <tr key={s.id}>
                <td>{s.label}</td>
                <td className="text-right tabular-nums">{s.id === "none" ? "—" : `${s.coverage.toFixed(0)}%`}</td>
                {s.tfAt.map((t) => <td key={t.months} className="text-right tabular-nums">{p1(t.tf)}</td>)}
                <td className={`text-right tabular-nums font-semibold ${s.tfAtImpact < TF_THRESHOLD ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{p1(s.tfAtImpact)}</td>
                <td className="text-right tabular-nums">{s.weeksBelowThreshold == null ? "Not reached" : s.weeksBelowThreshold === 0 ? "At start" : `Month ${Math.max(1, months(s.weeksBelowThreshold))}`}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="text-[10px] text-muted-foreground">Values at 12, 24 and 36 months are taken immediately before any round due in that month. Impact survey: month {impactMonth}, six months after round {r.rounds}.</p>
      </div>

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Simulation results for {r.lga}</h5>
        <Suspense fallback={<div className="flex min-h-[320px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Preparing the simulation figure…</div>}>
          <TrachomaSimulationFigure lga={current} result={r} />
        </Suspense>
      </div>

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Calibration to the recorded TF surveys</h5>
        <Suspense fallback={<div className="flex min-h-[200px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Preparing the calibration…</div>}>
          <TrachomaCalibration lgas={lgas} selected={current} onSelect={onSelect} />
        </Suspense>
      </div>

      <div className="min-w-0 space-y-2">
        <h5 className="text-xs font-semibold">Backward check: can the model reproduce past surveys?</h5>
        <Suspense fallback={<div className="flex min-h-[200px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Preparing the backward check…</div>}>
          <TrachomaHindcast lgas={lgas} selected={current} onSelect={onSelect} />
        </Suspense>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h5 className="text-xs font-semibold">How a projection is produced</h5>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
            <li><span className="text-foreground">Calibration.</span> The most recent TF for the LGA is taken as the level its present conditions sustain. β is solved so that the model at equilibrium returns exactly that TF, which also fixes the starting share of children in S, I, A and D. Where the LGA has earlier TF surveys, β is also fitted to the interval ending at the latest survey, and the higher of the two values is used.</li>
            <li><span className="text-foreground">Treatment.</span> The campaign now under supervision is round 1. Further rounds follow yearly up to the number WHO schedules for the TF band. At each round, uptake × efficacy of children in I move to S and the same share in A move to D, since clinical signs outlast the infection.</li>
            <li><span className="text-foreground">Transmission between rounds.</span> The four equations are integrated with a fourth-order Runge–Kutta scheme in steps of a quarter of a week. Infection that was not cleared spreads again at a rate set by β, which is why TF recovers between rounds where uptake is low.</li>
            <li><span className="text-foreground">F&E scenario.</span> Children with discharge are taken as {MODEL.uncleanInfectiousness} times as infectious; flies on faces and unimproved water add up to {MODEL.flyWeight * 100}% and {MODEL.waterWeight * 100}% to transmission. β is scaled by the ratio of this factor at target levels to its observed value.</li>
            <li><span className="text-foreground">Simulation figure.</span> The run is repeated {ENSEMBLE.draws} times with the starting TF, uptake and efficacy drawn from their plausible ranges, giving the shaded ranges and the share of runs below 5%. The grid in panel B repeats it across uptake from {SURFACE.uptake[0]}% to {SURFACE.uptake[SURFACE.uptake.length - 1]}% and transmission reductions up to {SURFACE.reduction[SURFACE.reduction.length - 1]}%.</li>
            <li><span className="text-foreground">Reading the result.</span> Projected TF is read at the impact survey and compared with 5%. The uptake needed to pass is found by repeating the run at different uptake levels. The shaded range repeats it at the confidence limits of observed uptake and at {MODEL.efficacyRange[0] * 100}% and {MODEL.efficacyRange[1] * 100}% efficacy.</li>
          </ol>
        </div>
        <div>
          <h5 className="text-xs font-semibold">How the KoboToolbox feed drives the model</h5>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
            <li>Each checklist submission carries one supervision visit and its household interviews, including the observation of every child aged 1–9. The dashboard receives new submissions as KoboToolbox reports them, and checks for missed ones about once a minute.</li>
            <li>On arrival, interviews from Trachoma campaigns are grouped by LGA. Uptake, clean faces, flies, latrine use and water source are re-estimated with household-cluster confidence intervals.</li>
            <li>Those estimates are the model inputs listed above. When any of them changes, the LGA is calibrated and simulated again; nothing is stored, so the figures always match the submissions on screen and the filters applied.</li>
            <li>Recorded TF surveys enter the same way: adding or correcting one changes the starting prevalence, the LGA is fitted again to its survey record and the run repeats. The record is re-read about once a minute.</li>
          </ol>
          <p className="mt-2 rounded-md border bg-muted/40 p-2 text-[11px] leading-relaxed"><strong>Data in this run:</strong> {inp.households.toLocaleString()} household interview(s) and {inp.childrenObserved.toLocaleString()} child observation(s) in {r.lga}; {submissions.toLocaleString()} Trachoma supervision visit(s) in the current filters{latestSubmission ? `, the latest received ${new Date(latestSubmission).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}` : ""}.</p>
        </div>
      </div>

      <div>
        <h5 className="text-xs font-semibold">Model results by LGA</h5>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead><tr><th className="text-left">State / LGA</th><th className="text-right">Starting TF</th><th className="text-right">R₀</th><th className="text-right">Uptake</th><th className="text-right">Rounds</th><th className="text-right">TF at impact survey</th><th className="text-right">With F&E targets</th><th className="text-right">Uptake needed</th></tr></thead>
            <tbody>{pageResults.map((x) => (
              <tr key={x.key} className={`cursor-pointer ${x.key === r.key ? "bg-primary/10" : "hover:bg-muted/50"}`} onClick={() => onSelect(x.key)} aria-selected={x.key === r.key}>
                <td><span className="font-semibold">{x.lga}</span><span className="block text-[10px] text-muted-foreground">{x.state}</span></td>
                <td className="text-right tabular-nums">{p1(x.inputs.tf)}{x.inputs.tfBasis !== "measured" && <span title={x.inputs.tfBasis === "modelled" ? "Modelled, no survey recorded" : "Reference value"}>*</span>}</td>
                <td className="text-right tabular-nums">{x.calibration.r0.toFixed(2)}</td>
                <td className="text-right tabular-nums">{x.inputs.coverage.toFixed(0)}%{x.inputs.coverageBasis === "target" && <span title="Assumed, no uptake answers">†</span>}</td>
                <td className="text-right tabular-nums">{x.rounds}</td>
                <td className={`text-right tabular-nums font-semibold ${x.scenarios[1]!.tfAtImpact < TF_THRESHOLD ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{p1(x.scenarios[1]!.tfAtImpact)}</td>
                <td className="text-right tabular-nums">{x.inputs.hasHygieneData ? p1(x.scenarios[2]!.tfAtImpact) : "—"}</td>
                <td className="text-right tabular-nums">{x.requiredCoverage == null ? "Not attainable" : x.requiredCoverage === 0 ? "Below 5% already" : `${Math.ceil(x.requiredCoverage)}%`}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <TablePagination page={pager.page} pageSize={pager.pageSize} total={lgas.length} onPage={pager.setPage} />
        <p className="text-[10px] text-muted-foreground">* Starting TF not measured. † Uptake assumed at {COVERAGE_TARGET}%. Select a row to simulate that LGA.</p>
      </div>

      <div className="text-[11px] leading-relaxed text-muted-foreground">
        <h5 className="text-xs font-semibold text-foreground">Limits of the model</h5>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>The most recent TF is treated as an equilibrium unless the LGA's earlier surveys require a higher transmission level. A survey taken soon after a treatment round that is not on record understates transmission, and the projection is then optimistic.</li>
          <li>Durations of infection and disease and azithromycin efficacy are fixed published values, not estimates from this programme. The weights given to discharge, flies and water and the {MODEL.efficacyRange[0] * 100}–{MODEL.efficacyRange[1] * 100}% efficacy range are working assumptions awaiting programme confirmation. Results are sensitive to all of them.</li>
          <li>Children 1–9 are modelled as one well-mixed group. Infection in older ages, movement between LGAs and clustering within households are not represented.</li>
          <li>Uptake is self-reported in a supervision sample and counts only households that swallowed all medicine offered.</li>
          <li>TT is not part of the model. It reflects scarring accumulated over decades and responds to surgery, not to changes in transmission over this horizon.</li>
          <li>Projections support planning between surveys. Decisions to stop or continue MDA rest on a population-based impact survey.</li>
        </ul>
        <h5 className="mt-3 text-xs font-semibold text-foreground">Sources for the model</h5>
        <p className="mt-1">The four states are those of Pinsent &amp; Hollingsworth (2018), who write them S, I, ID and D; A here is their ID. That structure was compared with three alternatives and selected in Pinsent &amp; Gambhir (2017). The version used here corresponds to their Model 1, in which children in D are not reinfected, and omits two features of the published models: age structure, and the “ladder of infection” introduced by Gambhir et al. (2009), under which each further infection is cleared faster.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-4">
          {REFERENCES.map((ref) => <li key={ref.doi}>{ref.text} <a className="underline underline-offset-2" href={`https://doi.org/${ref.doi}`} target="_blank" rel="noreferrer">doi:{ref.doi}</a>{ref.use ? ` — ${ref.use}` : ""}</li>)}
        </ol>
      </div>
    </section>
  );
}
