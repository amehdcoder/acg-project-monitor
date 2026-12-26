import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TablePagination, usePagedRows } from "./tablePagination";
import { TF_THRESHOLD, type LgaFindings } from "@/lib/isc/trachomaAnalysis";
import { HISTORY, MODEL, type FittedInterval, type HistoryFit } from "@/lib/isc/trachomaTransmissionModel";
import { calibrateToSurveys, fittedCurve, type CalibratedLga, type CalibrationRow, type CalibrationSummary } from "@/lib/isc/trachomaCalibration";

const INK = "hsl(var(--foreground))";
const SOFT = "hsl(var(--muted-foreground))";
const RULE = "hsl(var(--border))";
const PAPER = "hsl(var(--background))";
const C: Record<FittedInterval["treatment"] | "constant" | "threshold" | "ok" | "miss", string> = {
  recorded: "hsl(258 62% 46%)", surveillance: "hsl(28 95% 50%)", unknown: "hsl(199 84% 40%)",
  constant: "hsl(330 70% 48%)", threshold: "hsl(350 72% 52%)", ok: "hsl(172 72% 32%)", miss: "hsl(350 72% 52%)",
};
const NONE: CalibrationRow[] = [];
const pc = (v: number, d = 1) => `${v.toFixed(d)}%`;
const signed = (v: number, d = 2) => `${v > 0.004 ? "+" : v < -0.004 ? "−" : ""}${Math.abs(v).toFixed(d)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const TREATMENT_LABEL: Record<FittedInterval["treatment"], string> = { recorded: "Rounds recorded", surveillance: "None before a surveillance survey", unknown: "Rounds unknown" };
const treatmentText = (iv: FittedInterval) => iv.treatment === "recorded" ? `${plural(iv.rounds, "round")} recorded, applied at ${HISTORY.uptake}% uptake`
  : iv.treatment === "surveillance" ? "None; later survey is a surveillance survey" : "Unknown; none applied, level is net of any treatment";
const resultText = (iv: FittedInterval) => iv.reproduced ? "Reproduced" : iv.bound === "floor" ? "Fell faster than the model allows" : iv.bound === "ceiling" ? "Rose faster than the model allows" : "Not reproduced";

function Panel({ tag, title, note, wide, children }: { tag: string; title: string; note?: string | undefined; wide?: boolean | undefined; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-lg border bg-background p-3 ${wide ? "lg:col-span-2" : ""}`}>
      <p className="text-xs font-semibold"><span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded bg-foreground text-[11px] text-background">{tag}</span>{title}</p>
      {note && <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{note}</p>}
      <div className="mt-2 overflow-x-auto">{children}</div>
    </div>
  );
}

/** Upper panel: the fitted curve through the surveys. Lower strip: the reproduction number fitted to each interval. */
function History({ lga, fit }: { lga: string; fit: HistoryFit }) {
  const curve = useMemo(() => fittedCurve(fit), [fit]);
  const W = 860, L = 48, R = 18, T = 14, H1 = 250, GAP = 26, H2 = 86, B = 34, H = T + H1 + GAP + H2 + B;
  const y0 = fit.surveys[0]!.survey_year, y1 = fit.surveys[fit.surveys.length - 1]!.survey_year;
  const top = Math.max(TF_THRESHOLD * 1.4, ...fit.surveys.map((s) => Math.max(s.tf_prevalence!, s.tf_ci_high ?? 0)), ...curve.segments.flatMap((s) => s.points.map((p) => p.tf)), ...(curve.constant ?? []).map((p) => p.tf)) * 1.1;
  const x = (yr: number) => L + ((yr - y0 + 0.2) / (y1 - y0 + 0.4)) * (W - L - R);
  const y = (v: number) => T + (1 - Math.min(top, v) / top) * H1;
  const rTop = Math.max(1.4, ...fit.intervals.map((i) => i.r0)) * 1.08, rBottom = Math.min(0.6, ...fit.intervals.map((i) => i.r0)) * 0.92;
  const ry = (v: number) => T + H1 + GAP + (1 - (v - rBottom) / (rTop - rBottom)) * H2;
  const path = (pts: { year: number; tf: number }[]) => pts.map((p, k) => `${k ? "L" : "M"}${x(p.year).toFixed(1)},${y(p.tf).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[580px]" role="img" aria-label={`Model fitted to the recorded TF surveys in ${lga}, with the reproduction number fitted to each interval`}>
      {Array.from({ length: 5 }, (_, k) => (top / 4) * k).map((v) => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={RULE} /><text x={L - 5} y={y(v) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>{v.toFixed(v < 10 ? 1 : 0)}%</text></g>
      ))}
      <text transform={`translate(11 ${T + H1 / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>TF in children 1–9</text>
      {fit.intervals.map((iv) => (
        <g key={iv.from.survey_year}>
          <rect x={x(iv.from.survey_year)} y={T} width={x(iv.to.survey_year) - x(iv.from.survey_year)} height={H1} fill={C[iv.treatment]} fillOpacity={0.06} />
          <rect x={x(iv.from.survey_year) + 1} y={T + H1 - 4} width={Math.max(1, x(iv.to.survey_year) - x(iv.from.survey_year) - 2)} height={4} fill={C[iv.treatment]} fillOpacity={0.8} />
          {iv.roundWeeks.map((w) => <path key={w} transform={`translate(${x(iv.from.survey_year + w / 52)} ${T + 2})`} d="M-4,0 L4,0 L0,7 Z" fill={C.recorded}><title>Recorded treatment round</title></path>)}
        </g>
      ))}
      <line x1={L} x2={W - R} y1={y(TF_THRESHOLD)} y2={y(TF_THRESHOLD)} stroke={C.threshold} strokeDasharray="5 4" />
      <text x={W - R - 2} y={y(TF_THRESHOLD) - 4} textAnchor="end" fontSize={9} fill={C.threshold}>WHO threshold 5%</text>
      {curve.constant && <path d={path(curve.constant)} fill="none" stroke={C.constant} strokeWidth={1.5} strokeDasharray="6 4" strokeLinejoin="round" />}
      {curve.segments.map((s) => <path key={s.interval.from.survey_year} d={path(s.points)} fill="none" stroke={C[s.interval.treatment]} strokeWidth={2.5} strokeLinejoin="round" />)}
      {fit.surveys.map((sv) => (
        <g key={sv.survey_year}>
          {sv.tf_ci_low != null && sv.tf_ci_high != null && <line x1={x(sv.survey_year)} x2={x(sv.survey_year)} y1={y(sv.tf_ci_high)} y2={y(sv.tf_ci_low)} stroke={INK} strokeWidth={1.25} />}
          <circle cx={x(sv.survey_year)} cy={y(sv.tf_prevalence!)} r={5} fill={PAPER} stroke={INK} strokeWidth={2}><title>{`${sv.survey_year} ${sv.survey_type} survey: TF ${pc(sv.tf_prevalence!, 2)}`}</title></circle>
          <text x={x(sv.survey_year) + 8} y={y(sv.tf_prevalence!) - 8} fontSize={9.5} fontWeight={600} fill={INK}>{pc(sv.tf_prevalence!)}</text>
        </g>
      ))}

      <line x1={L} x2={W - R} y1={ry(1)} y2={ry(1)} stroke={INK} strokeOpacity={0.5} strokeDasharray="3 3" />
      <text x={L - 5} y={ry(1) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>1.0</text>
      <text x={L - 5} y={ry(rTop) + 8} textAnchor="end" fontSize={9.5} fill={SOFT}>{rTop.toFixed(1)}</text>
      <text x={L - 5} y={ry(rBottom)} textAnchor="end" fontSize={9.5} fill={SOFT}>{rBottom.toFixed(1)}</text>
      <text transform={`translate(11 ${T + H1 + GAP + H2 / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>Fitted R₀</text>
      <rect x={L} y={T + H1 + GAP} width={W - L - R} height={H2} fill="none" stroke={RULE} />
      {fit.constant && <line x1={x(y0)} x2={x(y1)} y1={ry(fit.constant.r0)} y2={ry(fit.constant.r0)} stroke={C.constant} strokeWidth={1.25} strokeDasharray="6 4" />}
      {fit.intervals.map((iv) => (
        <g key={iv.from.survey_year}>
          <line x1={x(iv.from.survey_year)} x2={x(iv.to.survey_year)} y1={ry(iv.r0)} y2={ry(iv.r0)} stroke={C[iv.treatment]} strokeWidth={3} strokeLinecap="round"><title>{`${iv.from.survey_year}–${iv.to.survey_year}: R₀ ${iv.r0.toFixed(2)}, settling at TF ${pc(iv.sustainedTf)} untreated`}</title></line>
          <text x={(x(iv.from.survey_year) + x(iv.to.survey_year)) / 2} y={ry(iv.r0) - 6} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={INK}>{iv.r0.toFixed(2)}</text>
        </g>
      ))}
      {Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k).map((yr) => <text key={yr} x={x(yr)} y={H - B + 14} textAnchor="middle" fontSize={9.5} fill={SOFT}>{yr}</text>)}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={SOFT}>Survey year</text>
    </svg>
  );
}

/** Model against survey for every interval, on square-root axes so that values near 5% can be read. */
function Agreement({ lgas, selectedKey }: { lgas: CalibratedLga[]; selectedKey: string }) {
  const W = 420, H = 336, L = 48, R = 14, T = 12, B = 42;
  const all = lgas.flatMap((l) => l.fit.intervals.map((iv, k) => ({ l, iv, constant: l.fit.constant ? l.fit.constant.modelTf[k] : null })));
  const max = Math.max(10, ...all.map((p) => Math.max(p.iv.observed, p.iv.modelTf, p.constant ?? 0))) * 1.05;
  const x = (v: number) => L + Math.sqrt(Math.min(max, Math.max(0, v)) / max) * (W - L - R);
  const y = (v: number) => H - B - Math.sqrt(Math.min(max, Math.max(0, v)) / max) * (H - T - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="img" aria-label="Model TF against surveyed TF for every interval, fitted per interval and with one level held throughout">
      <rect x={x(0)} y={y(TF_THRESHOLD)} width={x(TF_THRESHOLD) - x(0)} height={y(0) - y(TF_THRESHOLD)} fill={C.ok} fillOpacity={0.08} />
      <rect x={x(TF_THRESHOLD)} y={y(max)} width={x(max) - x(TF_THRESHOLD)} height={y(TF_THRESHOLD) - y(max)} fill={C.ok} fillOpacity={0.08} />
      {[0, 1, 2.5, 5, 10, 20, 30, 50].filter((t) => t <= max).map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={RULE} /><line x1={x(t)} x2={x(t)} y1={T} y2={H - B} stroke={RULE} />
          <text x={L - 5} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>{t}</text><text x={x(t)} y={H - B + 13} textAnchor="middle" fontSize={9.5} fill={SOFT}>{t}</text>
        </g>
      ))}
      <path d={Array.from({ length: 41 }, (_, k) => `${k ? "L" : "M"}${x((max * k) / 40).toFixed(1)},${y((max * k) / 40).toFixed(1)}`).join("")} fill="none" stroke={INK} strokeWidth={1.25} />
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize={10} fill={SOFT}>Model, TF %</text>
      <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>Found by the survey, TF %</text>
      {all.map(({ l, iv, constant }) => constant == null ? null : (
        <path key={`c-${l.key}-${iv.to.survey_year}`} transform={`translate(${x(constant)} ${y(iv.observed)})`} d="M0,-4.5 L4.5,0 L0,4.5 L-4.5,0 Z" fill={PAPER} stroke={C.constant} strokeWidth={1.5} strokeOpacity={l.key === selectedKey ? 1 : 0.55}><title>{`${l.lga} ${iv.to.survey_year}, one level throughout: model ${pc(constant)}, survey ${pc(iv.observed)}`}</title></path>
      ))}
      {all.map(({ l, iv }) => (
        <circle key={`f-${l.key}-${iv.to.survey_year}`} cx={x(iv.modelTf)} cy={y(iv.observed)} r={l.key === selectedKey ? 5.5 : 4} fill={C[iv.treatment]} fillOpacity={0.9} stroke={l.key === selectedKey ? INK : PAPER} strokeWidth={l.key === selectedKey ? 1.75 : 1}><title>{`${l.lga} ${iv.from.survey_year}–${iv.to.survey_year}: model ${pc(iv.modelTf, 2)}, survey ${pc(iv.observed, 2)}`}</title></circle>
      ))}
    </svg>
  );
}

const Key = ({ color, shape = "dot", children }: { color: string; shape?: "dot" | "bar" | "dash" | "ring" | "diamond" | undefined; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    {shape === "dash" ? <span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: color }} />
      : shape === "diamond" ? <span className="inline-block h-2 w-2 rotate-45" style={{ border: `1.5px solid ${color}` }} />
        : <span className={shape === "bar" ? "inline-block h-1 w-5 rounded-full" : "inline-block h-2.5 w-2.5 rounded-full"} style={shape === "ring" ? { border: `2px solid ${color}` } : { background: color }} />}
    {children}
  </span>
);

export default function TrachomaCalibration({ lgas, selected, onSelect }: { lgas: LgaFindings[]; selected: LgaFindings; onSelect: (key: string) => void }) {
  const [c, setC] = useState<CalibrationSummary | null>(null);
  useEffect(() => { const t = setTimeout(() => setC(calibrateToSurveys(lgas)), 0); return () => clearTimeout(t); }, [lgas]);
  const pager = usePagedRows(c?.rows ?? NONE, 10);
  if (!c) return <div className="flex min-h-[200px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Fitting the model to the recorded surveys…</div>;
  if (!c.intervals) return <p className="rounded-md border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">Calibration to the survey record needs at least two TF surveys in the same LGA. None of the areas in the current filters has that yet. Each LGA is fitted automatically as soon as its second TF survey is recorded; until then the projection rests on the single most recent survey.</p>;

  const mine = c.lgas.find((l) => l.key === selected.key) ?? null;
  const all = c.reproduced === c.intervals;
  const waiting = [c.oneSurvey ? `${plural(c.oneSurvey, "LGA")} with one TF survey` : "", c.noSurvey ? `${c.noSurvey} with none` : ""].filter(Boolean).join(" and ");
  const tiles: [string, string, string][] = [
    ["LGAs calibrated", String(c.lgas.length), waiting ? `${waiting} not yet calibrated` : "Every LGA in scope has two or more TF surveys"],
    ["Survey results reproduced", `${c.reproduced} of ${c.intervals}`, `To within ${HISTORY.tolerance} percentage points`],
    ["Largest difference", `${c.maxAbsDifference.toFixed(2)} pts`, "Model minus survey, any interval"],
    ["One level held throughout", c.constantRmse == null ? "—" : `${c.constantRmse.toFixed(2)} pts`, c.constantRmse == null ? "Needs an LGA with three or more TF surveys" : `Root-mean-square difference, ${plural(c.constantLgas, "LGA")} with three or more surveys`],
    ["Projection raised by the record", String(c.carried.length), c.carried.length ? c.carried.map((l) => l.lga).join(", ") : "No LGA requires a higher level than its latest survey"],
  ];

  return (
    <div className="space-y-4">
      <p className="max-w-4xl text-[11px] leading-relaxed text-muted-foreground">The model is fitted to the TF surveys recorded for each LGA. Between every two consecutive surveys the transmission coefficient β is solved so that the model, started at the earlier survey, arrives at the later one. The fit is repeated whenever a survey is added, corrected or removed, and applies to any LGA with two or more TF surveys without further set-up.</p>

      <div className={`rounded-md border p-3 text-xs leading-relaxed ${all ? "border-emerald-500/50 bg-emerald-500/10" : "border-amber-500/50 bg-amber-500/10"}`} role="status" aria-label="Result of the calibration">
        <p className="font-semibold">{all ? "The fitted model passes through every recorded TF survey" : `The fitted model reproduces ${c.reproduced} of ${c.intervals} recorded TF results`}</p>
        <p className="mt-1">
          {plural(c.intervals, "interval")} between surveys in {plural(c.lgas.length, "LGA")} were fitted; the largest difference between model and survey is {c.maxAbsDifference.toFixed(2)} percentage points.
          {c.unreached.length > 0 && ` Not reproduced: ${c.unreached.map((r) => `${r.lga} ${r.from.survey_year}–${r.to.survey_year} (${resultText(r).toLowerCase()})`).join("; ")}.`}
          {" "}Because one level is fitted per interval, this agreement is obtained by construction. It shows that the model can describe the record and what transmission the record implies; whether the model can predict a survey it has not seen is the question answered by the backward check below.
          {c.constantRmse != null && ` With a single level held over an LGA's whole record, the model differs from the surveys by ${c.constantRmse.toFixed(2)} points (root mean square), which is the part of the record that requires transmission to have changed.`}
          {c.treatment.unknown > 0 && ` In ${c.treatment.unknown} of ${c.intervals} intervals the number of rounds delivered is unknown. No treatment is applied there, so the fitted level is transmission net of whatever treatment took place and understates the underlying level if rounds were given.`}
          {c.carried.length > 0 && ` In ${c.carried.map((l) => l.lga).join(", ")} the level fitted to the latest interval is higher than the level that would merely sustain the latest TF, and the projection carries the higher level forward.`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, sub]) => <div key={label} className="rounded-lg border p-2.5"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p><p className="text-[10px] leading-snug text-muted-foreground">{sub}</p></div>)}
      </div>

      <figure className="min-w-0 space-y-2">
        <div className="grid gap-3 lg:grid-cols-3">
          <Panel wide tag="A" title={`Fitted model and recorded surveys, ${selected.lga}`} note={mine ? "Upper: fitted TF between surveys. Lower: the reproduction number fitted to each interval; above 1 infection sustains itself, below 1 it dies out." : undefined}>
            {mine ? <History lga={selected.lga} fit={mine.fit} /> : <p className="p-4 text-xs text-muted-foreground">{selected.lga} has fewer than two TF surveys, so there is no interval to fit. It will be calibrated automatically when a second TF survey is recorded. Select another LGA in the table below.</p>}
          </Panel>
          <Panel tag="B" title="Model against survey, all LGAs" note="On the diagonal the model equals the survey. Shaded corners are the same side of 5%.">
            <Agreement lgas={c.lgas} selectedKey={selected.key} />
          </Panel>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
          <Key color={INK} shape="ring">Survey result</Key>
          {(Object.keys(TREATMENT_LABEL) as FittedInterval["treatment"][]).filter((t) => c.treatment[t] > 0).map((t) => <Key key={t} color={C[t]} shape="bar">Fitted · {TREATMENT_LABEL[t].toLowerCase()}</Key>)}
          {c.constantRmse != null && <Key color={C.constant} shape="dash">One level held over the whole record</Key>}
          {c.constantRmse != null && <Key color={C.constant} shape="diamond">Same, in panel B</Key>}
        </div>
        <figcaption className="max-w-4xl text-[11px] leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Calibration of the transmission model to {plural(c.intervals + c.lgas.length, "TF survey")} in {plural(c.lgas.length, "LGA")}.</span> Surveys are dated by year. Each interval starts from the model's own state at the earlier survey, so the fitted curve is continuous. Recorded rounds use assumed yearly dates, with the last one six months before the later survey, and are applied at {HISTORY.uptake}% uptake and {MODEL.efficacy * 100}% efficacy. Whiskers are the survey's 95% confidence interval where one was recorded. Axes in B are on a square-root scale. A surveyed TF below {MODEL.tfFloor}% is fitted at {MODEL.tfFloor}%.</figcaption>
      </figure>

      <div>
        <h6 className="text-xs font-semibold">Fitted transmission, interval by interval</h6>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs" aria-label="Calibration by interval">
            <thead><tr><th className="text-left">LGA</th><th className="text-left">Surveys</th><th className="text-right">TF at start</th><th className="text-right">TF found</th><th className="text-right">Model TF</th><th className="text-right">Difference</th><th className="text-left">Treatment applied</th><th className="text-right">β per week</th><th className="text-right">R₀</th><th className="text-right">Settles at, untreated</th><th className="text-left">Result</th></tr></thead>
            <tbody>{pager.pageRows.map((iv) => (
              <tr key={iv.id} className={`cursor-pointer ${iv.key === selected.key ? "bg-primary/10" : "hover:bg-muted/50"}`} onClick={() => onSelect(iv.key)}>
                <td><span className="font-semibold">{iv.lga}</span><span className="block text-[10px] text-muted-foreground">{iv.state}</span></td>
                <td className="whitespace-nowrap">{iv.from.survey_year} → {iv.to.survey_year}</td>
                <td className="text-right tabular-nums">{pc(iv.from.tf_prevalence!, 2)}</td>
                <td className="text-right tabular-nums font-semibold">{pc(iv.observed, 2)}</td>
                <td className="text-right tabular-nums font-semibold">{pc(iv.modelTf, 2)}</td>
                <td className="text-right tabular-nums">{signed(iv.difference)}</td>
                <td className={iv.treatment === "unknown" ? "text-amber-700 dark:text-amber-400" : undefined}>{treatmentText(iv)}</td>
                <td className="text-right tabular-nums">{iv.beta.toFixed(4)}</td>
                <td className="text-right tabular-nums">{iv.r0.toFixed(2)}</td>
                <td className="text-right tabular-nums">{iv.sustainedTf < 0.05 ? "Dies out" : pc(iv.sustainedTf)}</td>
                <td className={iv.reproduced ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>{resultText(iv)}{iv.latest && c.carried.some((l) => l.key === iv.key) && <span className="block text-[10px] text-muted-foreground">Carried into the projection</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <TablePagination page={pager.page} pageSize={pager.pageSize} total={c.rows.length} onPage={pager.setPage} />
        <p className="mt-1 text-[10px] leading-snug text-muted-foreground">Difference is model minus survey, in percentage points. “Settles at, untreated” is the TF the fitted level would sustain indefinitely with no treatment and no other change. Nothing in this table is saved; it is recomputed from the survey record.</p>
      </div>

      <div className="text-[11px] leading-relaxed text-muted-foreground">
        <h6 className="text-xs font-semibold text-foreground">How to read this calibration</h6>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li><span className="text-foreground">What is fitted.</span> One quantity per interval: β. Durations of infection and disease, azithromycin efficacy and the age band are the fixed values listed above and are not adjusted to improve the fit.</li>
          <li><span className="text-foreground">Why agreement is exact.</span> One free value against one survey result can always be made to agree where the result is attainable. The fit is therefore a description of the record, and the fitted R₀ values, not the closeness of the curve, are its finding.</li>
          <li><span className="text-foreground">Unknown rounds stay unknown.</span> No round count is assumed or filled in. Where treatment was in fact delivered in an interval marked unknown, the true transmission level is higher than the one shown, and entering the actual rounds corrects it.</li>
          <li><span className="text-foreground">Effect on the projection.</span> The projection uses the higher of two levels: the one that sustains the latest surveyed TF and the one fitted to the latest interval. The fitted level is the higher where TF rose between the last two surveys, and where TF fell only as far as it did despite recorded treatment rounds; the projection is then correspondingly less favourable. Otherwise the projection is unchanged.</li>
          <li><span className="text-foreground">Keeping current.</span> The survey record is re-read about once a minute and immediately after a survey is saved or removed here. An LGA whose record has not changed is not refitted.</li>
          <li><span className="text-foreground">Limits.</span> A change in fitted level between intervals may reflect treatment that was not recorded, a change in hygiene or sanitation, movement of infection between LGAs, or sampling variation between surveys. The calibration cannot distinguish between them.</li>
        </ul>
      </div>
    </div>
  );
}
