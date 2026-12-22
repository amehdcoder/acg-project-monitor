import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TablePagination, usePagedRows } from "./tablePagination";
import { TF_THRESHOLD, TT_THRESHOLD, type LgaFindings } from "@/lib/isc/trachomaAnalysis";
import { BASELINE_LABEL, HINDCAST, VARIANTS, VARIANT_LABEL, replay, runHindcast, type BaselineId, type Grade, type Hindcast, type HindcastInterval, type RiseRequirement, type Score, type VariantId } from "@/lib/isc/trachomaHindcast";
import { MODEL } from "@/lib/isc/trachomaTransmissionModel";
import { ENSEMBLE } from "@/lib/isc/trachomaSimulationFigure";

const INK = "hsl(var(--foreground))";
const SOFT = "hsl(var(--muted-foreground))";
const RULE = "hsl(var(--border))";
const C = { ok: "hsl(172 72% 32%)", miss: "hsl(350 72% 52%)", recorded: "hsl(258 62% 46%)", surveillance: "hsl(28 95% 50%)", trend: "hsl(210 72% 46%)", carried: "hsl(40 95% 48%)", ribbon: "hsl(258 62% 52%)" };
const GRADE: Record<Grade, { label: string; cls: string }> = {
  supported: { label: "Supported by past surveys", cls: "border-emerald-500/50 bg-emerald-500/10" },
  partial: { label: "Partly supported by past surveys", cls: "border-amber-500/50 bg-amber-500/10" },
  "not-supported": { label: "Not supported by past surveys", cls: "border-rose-500/50 bg-rose-500/10" },
  insufficient: { label: "Not yet testable", cls: "border-border bg-muted/40" },
};
const NONE: HindcastInterval[] = [];
const pp = (v: number | null, d = 1) => (v == null ? "—" : v.toFixed(d));
const pc = (v: number, d = 1) => `${v.toFixed(d)}%`;
const signed = (v: number | null, d = 1) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`);
const yy = (iv: HindcastInterval) => `${iv.from.survey_year}–${String(iv.to.survey_year).slice(2)}`;
const treatment = (iv: HindcastInterval) => (iv.tier === "recorded" ? `${iv.recorded} round${iv.recorded === 1 ? "" : "s"} recorded` : iv.tier === "surveillance" ? "Not recorded; none expected before a surveillance survey" : "Unknown");
const skillText = (s: Score) => (s.skill == null ? "—" : `${s.skill > 0 ? "+" : s.skill < 0 ? "−" : ""}${Math.abs(s.skill * 100).toFixed(0)}%`);

function Panel({ tag, title, note, wide, children }: { tag: string; title: string; note?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-lg border bg-background p-3 ${wide ? "lg:col-span-2" : ""}`}>
      <p className="text-xs font-semibold"><span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded bg-foreground text-[11px] text-background">{tag}</span>{title}</p>
      {note && <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{note}</p>}
      <div className="mt-2 overflow-x-auto">{children}</div>
    </div>
  );
}

/** Square-root axes spread the low prevalences where the threshold sits. */
function Agreement({ label, max, ticks, threshold, unit, children }: { label: string; max: number; ticks: number[]; threshold: number; unit: string; children: (x: (v: number) => number, y: (v: number) => number) => ReactNode }) {
  const W = 420, H = 330, L = 48, R = 14, T = 12, B = 42;
  const x = (v: number) => L + Math.sqrt(Math.min(max, Math.max(0, v)) / max) * (W - L - R);
  const y = (v: number) => H - B - Math.sqrt(Math.min(max, Math.max(0, v)) / max) * (H - T - B);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="img" aria-label={label}>
      <rect x={x(0)} y={y(threshold)} width={x(threshold) - x(0)} height={y(0) - y(threshold)} fill={C.ok} fillOpacity={0.08} />
      <rect x={x(threshold)} y={y(max)} width={x(max) - x(threshold)} height={y(threshold) - y(max)} fill={C.ok} fillOpacity={0.08} />
      {ticks.filter((t) => t <= max).map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={RULE} />
          <line x1={x(t)} x2={x(t)} y1={T} y2={H - B} stroke={RULE} />
          <text x={L - 5} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>{t}</text>
          <text x={x(t)} y={H - B + 13} textAnchor="middle" fontSize={9.5} fill={SOFT}>{t}</text>
        </g>
      ))}
      <line x1={x(threshold)} x2={x(threshold)} y1={T} y2={H - B} stroke={C.miss} strokeDasharray="4 3" strokeOpacity={0.7} />
      <line x1={L} x2={W - R} y1={y(threshold)} y2={y(threshold)} stroke={C.miss} strokeDasharray="4 3" strokeOpacity={0.7} />
      <path d={Array.from({ length: 41 }, (_, k) => `${k ? "L" : "M"}${x((max * k) / 40).toFixed(1)},${y((max * k) / 40).toFixed(1)}`).join("")} fill="none" stroke={INK} strokeWidth={1.25} />
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize={10} fill={SOFT}>Model, {unit}</text>
      <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>Found by the survey, {unit}</text>
      {children(x, y)}
    </svg>
  );
}

function Replay({ lga, intervals, variant }: { lga: string; intervals: HindcastInterval[]; variant: VariantId }) {
  const runs = useMemo(() => intervals.map((iv) => ({ iv, r: replay(iv, variant) })), [intervals, variant]);
  const W = 860, H = 270, L = 46, R = 16, T = 12, B = 34;
  const y0 = intervals[0].from.survey_year, y1 = intervals[intervals.length - 1].to.survey_year;
  const top = Math.max(TF_THRESHOLD * 1.4, ...runs.flatMap(({ iv, r }) => [iv.obsHigh, iv.from.tf_prevalence! * 1.15, ...r.upper.map((p) => p.tf)])) * 1.06;
  const x = (yr: number) => L + ((yr - y0 + 0.25) / (y1 - y0 + 0.5)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const line = (iv: HindcastInterval, pts: { week: number; tf: number }[]) => pts.map((p, k) => `${k ? "L" : "M"}${x(iv.from.survey_year + p.week / 52).toFixed(1)},${y(p.tf).toFixed(1)}`).join("");
  const surveys = [intervals[0].from, ...intervals.map((iv) => iv.to)];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`Replay of the model between TF surveys in ${lga}, compared with what each survey found`}>
      {Array.from({ length: 5 }, (_, k) => (top / 4) * k).map((v) => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={RULE} /><text x={L - 5} y={y(v) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>{v.toFixed(v < 10 ? 1 : 0)}%</text></g>
      ))}
      {Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k).map((yr) => <text key={yr} x={x(yr)} y={H - B + 14} textAnchor="middle" fontSize={9.5} fill={SOFT}>{yr}</text>)}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={SOFT}>Survey year</text>
      <line x1={L} x2={W - R} y1={y(TF_THRESHOLD)} y2={y(TF_THRESHOLD)} stroke={C.miss} strokeDasharray="5 4" />
      {runs.map(({ iv, r }) => (
        <g key={iv.id}>
          <path d={`${line(iv, r.upper)}${[...r.lower].reverse().map((p) => `L${x(iv.from.survey_year + p.week / 52).toFixed(1)},${y(p.tf).toFixed(1)}`).join("")}Z`} fill={C.ribbon} fillOpacity={0.14} />
          <path d={line(iv, r.upper)} fill="none" stroke={C.ribbon} strokeOpacity={0.55} strokeWidth={1} />
          <path d={line(iv, r.lower)} fill="none" stroke={C.ribbon} strokeOpacity={0.55} strokeWidth={1} />
          <path d={line(iv, r.central)} fill="none" stroke={iv.tier === "unknown" ? SOFT : C[iv.tier]} strokeWidth={r.centralKind === "predicted" ? 2 : 1.25} strokeDasharray={r.centralKind === "predicted" ? undefined : "3 3"} strokeLinejoin="round" />
        </g>
      ))}
      {surveys.map((sv, k) => {
        const iv = k ? intervals[k - 1] : null;
        const ok = !iv || iv.variants[variant].consistent || iv.variants[variant].thresholdAgree === true;
        return (
          <g key={`${sv.survey_year}-${k}`}>
            {iv && <line x1={x(sv.survey_year)} x2={x(sv.survey_year)} y1={y(Math.min(top, iv.obsHigh))} y2={y(iv.obsLow)} stroke={INK} strokeWidth={1.25} />}
            <circle cx={x(sv.survey_year)} cy={y(sv.tf_prevalence!)} r={4.5} fill={k === 0 ? "hsl(var(--background))" : ok ? C.ok : C.miss} stroke={INK} strokeWidth={1.5}><title>{`${sv.survey_year} ${sv.survey_type} survey: TF ${pc(sv.tf_prevalence!)}`}</title></circle>
            <text x={x(sv.survey_year) + 8} y={y(sv.tf_prevalence!) - 7} fontSize={9.5} fill={INK}>{pc(sv.tf_prevalence!)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Reach({ intervals, variant }: { intervals: HindcastInterval[]; variant: VariantId }) {
  const shown = intervals.slice(0, 44);
  const perCol = Math.ceil(shown.length / 2), rowH = 16, T = 22, colW = 430, labelW = 132;
  const W = colW * 2, H = T + perCol * rowH + 8;
  const max = Math.max(10, ...shown.map((iv) => Math.max(iv.observed, iv.variants[variant].high)));
  const ticks = [0, 1, 5, 10, 20, 30, 50].filter((t) => t <= max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[640px]" role="img" aria-label="For every interval between surveys: the range of TF the model can produce and the TF the later survey found">
      {[0, 1].map((col) => {
        const x = (v: number) => col * colW + labelW + Math.sqrt(Math.min(max, Math.max(0, v)) / max) * (colW - labelW - 18);
        return (
          <g key={col}>
            {ticks.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={T - 4} y2={H - 6} stroke={t === TF_THRESHOLD ? C.miss : RULE} strokeDasharray={t === TF_THRESHOLD ? "4 3" : undefined} /><text x={x(t)} y={10} textAnchor="middle" fontSize={9} fill={SOFT}>{t}%</text></g>)}
            {shown.slice(col * perCol, (col + 1) * perCol).map((iv, k) => {
              const v = iv.variants[variant], cy = T + k * rowH + rowH / 2;
              const colour = iv.tier === "unknown" ? (v.consistent ? C.ok : C.miss) : C[iv.tier];
              return (
                <g key={iv.id}>
                  <text x={col * colW + labelW - 8} y={cy + 3} textAnchor="end" fontSize={9.5} fill={INK}>{iv.lga} {yy(iv)}</text>
                  <rect x={x(v.low)} y={cy - 3} width={Math.max(1, x(v.high) - x(v.low))} height={6} rx={3} fill={colour} fillOpacity={iv.tier === "unknown" ? 0.55 : 0.2}><title>{`${iv.lga} ${yy(iv)}: model ${pc(v.low)} to ${pc(v.high)}, survey ${pc(iv.observed)}`}</title></rect>
                  {v.predicted != null && <line x1={x(v.predicted)} x2={x(v.predicted)} y1={cy - 6} y2={cy + 6} stroke={colour} strokeWidth={2.5} />}
                  <circle cx={x(iv.observed)} cy={cy} r={3.5} fill="hsl(var(--background))" stroke={INK} strokeWidth={1.5} />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

const BASELINES: BaselineId[] = ["nochange", "trend", "pooled"];
const ci = (r: [number, number] | null, d = 1) => (r ? `${r[0].toFixed(d)}–${r[1].toFixed(d)}` : "—");
const SHORT: Record<VariantId | BaselineId, string> = {
  previous: "Model · previous survey", first: "Model · first survey", open: "Model · return left open",
  nochange: "No change", trend: "Previous trend continued", pooled: "Average change elsewhere",
};

/** Mean absolute error of each forecast with its 95% confidence interval, on one scale. */
function Forest({ h, variant }: { h: Hindcast; variant: VariantId }) {
  const rows: { id: VariantId | BaselineId; s: Score; model: boolean }[] = [...VARIANTS.map((v) => ({ id: v, s: h.point[v], model: true })), ...BASELINES.map((b) => ({ id: b, s: h.baselines[b], model: false }))];
  const W = 420, L = 148, R = 92, T = 20, rowH = 30, B = 30, H = T + rows.length * rowH + B;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.s.mae ?? 0, r.s.maeCi?.[1] ?? 0))) * 1.08;
  const x = (v: number) => L + (Math.min(max, v) / max) * (W - L - R);
  const step = max > 6 ? 2 : max > 3 ? 1 : 0.5;
  const ref = h.baselines.nochange.mae;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="img" aria-label="Mean absolute error of the model and of simple forecasts, with 95% confidence intervals">
      {Array.from({ length: Math.floor(max / step) + 1 }, (_, k) => k * step).map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={T - 4} y2={H - B} stroke={RULE} /><text x={x(t)} y={H - B + 13} textAnchor="middle" fontSize={9.5} fill={SOFT}>{t}</text></g>)}
      {ref != null && <line x1={x(ref)} x2={x(ref)} y1={T - 4} y2={H - B} stroke={INK} strokeDasharray="4 3" strokeOpacity={0.6} />}
      <line x1={L - 140} x2={W - 4} y1={T + VARIANTS.length * rowH} y2={T + VARIANTS.length * rowH} stroke={RULE} />
      {rows.map((r, k) => {
        const cy = T + k * rowH + rowH / 2, colour = r.model ? C.ribbon : SOFT, on = r.id === variant;
        return (
          <g key={r.id}>
            {on && <rect x={2} y={cy - rowH / 2 + 2} width={W - 4} height={rowH - 4} rx={4} fill={C.ribbon} fillOpacity={0.08} />}
            <text x={8} y={cy + 3} fontSize={10} fontWeight={on ? 700 : 400} fill={INK}>{SHORT[r.id]}</text>
            {r.s.maeCi && <line x1={x(r.s.maeCi[0])} x2={x(r.s.maeCi[1])} y1={cy} y2={cy} stroke={colour} strokeWidth={2} strokeLinecap="round" />}
            {r.s.mae != null && (r.model ? <rect x={x(r.s.mae) - 4.5} y={cy - 4.5} width={9} height={9} fill={colour} stroke="hsl(var(--background))" /> : <circle cx={x(r.s.mae)} cy={cy} r={4.5} fill="hsl(var(--background))" stroke={colour} strokeWidth={2} />)}
            <text x={W - 4} y={cy + 3} textAnchor="end" fontSize={9.5} fill={INK} className="tabular-nums">{r.s.mae == null ? "—" : `${r.s.mae.toFixed(2)} (${ci(r.s.maeCi, 2)})`}</text>
          </g>
        );
      })}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={SOFT}>Mean absolute error, percentage points</text>
    </svg>
  );
}

/** Share of survey results that fell inside the 50%, 80% and 95% prediction intervals, against the share expected. */
function Coverage({ s }: { s: Score }) {
  const cover = s.cover!;
  const W = 420, L = 44, R = 14, T = 16, B = 46, H = 250;
  const bars: [number, number][] = [[50, cover.p50], [80, cover.p80], [95, cover.p95]];
  const y = (v: number) => T + (1 - v / 100) * (H - T - B), band = (W - L - R) / bars.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[320px]" role="img" aria-label="Share of survey results inside the model's 50%, 80% and 95% prediction intervals, against the share expected">
      {[0, 25, 50, 75, 100].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={RULE} /><text x={L - 5} y={y(t) + 3} textAnchor="end" fontSize={9.5} fill={SOFT}>{t}%</text></g>)}
      {bars.map(([nominal, inside], k) => {
        const share = (inside / s.n) * 100, cx = L + band * (k + 0.5), short = share < nominal - 100 / s.n;
        return (
          <g key={nominal}>
            <rect x={cx - band * 0.28} y={y(share)} width={band * 0.56} height={Math.max(1, y(0) - y(share))} rx={3} fill={short ? C.miss : C.ok} fillOpacity={0.85}><title>{`${inside} of ${s.n} survey results inside the ${nominal}% interval`}</title></rect>
            <line x1={cx - band * 0.4} x2={cx + band * 0.4} y1={y(nominal)} y2={y(nominal)} stroke={INK} strokeWidth={2} strokeDasharray="5 3" />
            <text x={cx} y={y(share) - 5} textAnchor="middle" fontSize={10} fontWeight={600} fill={INK}>{inside} of {s.n}</text>
            <text x={cx} y={H - B + 14} textAnchor="middle" fontSize={10} fill={SOFT}>{nominal}% interval</text>
          </g>
        );
      })}
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize={10} fill={SOFT}>Dashed line: share expected if the intervals are honest</text>
    </svg>
  );
}

const riseText = (r: RiseRequirement): [string, string] => {
  if (r.minReturn == null) return ["Not reachable", "Outside the model even with no treatment and transmission fully returned to the level of the first survey"];
  if (r.minReturn <= 0.001) return ["Reachable without any return", "No treatment in the interval"];
  return [`At least ${Math.ceil(r.minReturn * 100)}% of the way back`, r.maxRoundsAtFullReturn == null ? "No treatment in the interval" : r.maxRoundsAtFullReturn === 0 ? "No treatment round in the interval" : `No more than ${r.maxRoundsAtFullReturn} treatment round${r.maxRoundsAtFullReturn === 1 ? "" : "s"}, and then only with a full return`];
};

const Key = ({ color, shape = "dot", children }: { color: string; shape?: "dot" | "bar" | "line" | "ring"; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className={shape === "bar" ? "inline-block h-1.5 w-5 rounded-full" : shape === "line" ? "inline-block h-3 w-0.5" : "inline-block h-2.5 w-2.5 rounded-full"} style={shape === "ring" ? { border: `1.5px solid ${color}` } : { background: color }} />{children}
  </span>
);

export default function TrachomaHindcast({ lgas, selected, onSelect }: { lgas: LgaFindings[]; selected: LgaFindings; onSelect: (key: string) => void }) {
  const [h, setH] = useState<Hindcast | null>(null);
  const [variant, setVariant] = useState<VariantId>("previous");
  useEffect(() => { const t = setTimeout(() => setH(runHindcast(lgas)), 0); return () => clearTimeout(t); }, [lgas]);
  const pager = usePagedRows(h?.intervals ?? NONE, 10);
  const mine = useMemo(() => (h ? h.intervals.filter((x) => x.key === selected.key) : []), [h, selected.key]);
  if (!h) return <div className="flex min-h-[200px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Replaying past surveys…</div>;
  if (!h.intervals.length && !h.tt.checks.length) return <p className="rounded-md border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">A backward check needs at least two surveys in the same LGA. None of the areas in the current filters has that yet; it will appear here as soon as a second TF or TT survey is recorded.</p>;

  const p = h.point[variant], u = h.unknown[variant], g = h.grade[variant], tt = h.tt.score;
  const rises = u.outside.filter((x) => x.observed > x.from.tf_prevalence!).length;
  const tfMax = Math.max(10, ...h.intervals.map((x) => Math.max(x.observed, x.variants[variant].high)));
  const ttMax = Math.max(0.5, ...h.tt.checks.map((c) => Math.max(c.observed, c.predicted)));
  const verdict: string[] = [];
  if (p.n) {
    verdict.push(`${p.n} past TF result${p.n === 1 ? "" : "s"} could be predicted outright (${[h.tiers.recorded ? `${h.tiers.recorded} with the rounds between surveys recorded` : "", h.tiers.surveillance ? `${h.tiers.surveillance} ending in a surveillance survey, before which no treatment is expected` : ""].filter(Boolean).join("; ")}). The mean absolute error was ${pp(p.mae)} percentage points, against ${pp(p.naiveMae)} for assuming TF had not changed, and ${p.agree} of ${p.n} predictions fell on the correct side of the 5% threshold.`);
    verdict.push(p.skill == null ? "" : p.skill > 0 ? "The model was closer to the later survey than the no-change assumption." : p.skill === 0 ? "With no treatment in the interval this configuration holds TF at its starting level, so here it is identical to the no-change assumption and adds no information." : "Assuming no change would have been closer than the model.");
    const best = h.baselines[h.bestBaseline];
    if (p.maeCi) verdict.push(`The 95% confidence interval of the model's error is ${ci(p.maeCi)} points${p.cover ? `, and ${p.cover.p95} of ${p.n} survey results fell inside the model's 95% prediction range` : ""}. The closest simple forecast, ${BASELINE_LABEL[h.bestBaseline].toLowerCase()}, had an error of ${pp(best.mae)} (${ci(best.maeCi)}).${p.vsNoChange && p.vsNoChange.low <= 0 && p.vsNoChange.high >= 0 ? " The difference from the no-change forecast cannot be told apart from zero." : ""}`);
  } else if (h.intervals.length) verdict.push("No interval between TF surveys has a known treatment history, so the accuracy of the model cannot yet be scored.");
  if (u.n) verdict.push(`For ${u.n} interval${u.n === 1 ? "" : "s"} the number of rounds delivered is unknown. In ${u.consistent} of them the surveyed TF lies within what the model can produce between no treatment and a round every year.${u.outside.length ? ` It cannot reproduce ${u.outside.map((x) => `${x.lga} ${yy(x)}`).join(", ")}${rises === u.outside.length ? ", where TF rose between surveys" : ""}.` : ""}`);
  const reliance = g === "supported" ? "On the criteria below, past surveys support using this configuration to plan between surveys."
    : g === "partial" ? "On the criteria below, past surveys support this configuration only in part. Its projections are suited to comparing scenarios, not to forecasting the result of a particular survey."
    : g === "not-supported" ? "On the criteria below, past surveys do not support this configuration as a forecast of survey results."
    : `Fewer than ${HINDCAST.minTests} results could be predicted outright, so reliance cannot be judged yet.`;

  const assumptions: [string, string, string, string][] = [
    ["Rounds between surveys", "Recorded count where entered; none before a surveillance survey; otherwise unknown", "Survey register; WHO schedules surveillance two or more years after MDA stops", "Unknown intervals are not scored. An unrecorded round before a surveillance survey makes the model too high."],
    ["Uptake in past rounds", `${HINDCAST.uptake}% (${HINDCAST.uptakeRange[0]}–${HINDCAST.uptakeRange[1]}% in the intervals)`, "WHO minimum; no uptake record exists for past rounds", "Higher true uptake makes the model too high, lower makes it too low."],
    ["Azithromycin efficacy", `${(MODEL.efficacy * 100).toFixed(0)}% (${MODEL.efficacyRange[0] * 100}–${MODEL.efficacyRange[1] * 100}% in the intervals)`, "Published value; range is a working assumption", "Moves every treated interval in the same direction."],
    ["Timing of rounds", "Yearly, the last one six months before the later survey", "WHO impact-survey timing; round dates are not on record", "Earlier rounds leave more time for TF to recover."],
    ["Level transmission returns to", "Three fixed set-ups: the previous survey, the first survey, or anywhere between drawn evenly", "Not estimated from the surveys being predicted", "This is the largest source of difference between the set-ups; none is tuned to the result."],
    ["Survey sampling error", `Reported confidence interval, or ±${ENSEMBLE.tfSpreadUnreported * 100}% of the value where none was reported`, "Survey register", "Narrower true intervals would count fewer results as reproduced."],
    ["Date of each survey", "The survey year", "Month is not recorded", "Up to a year of error in the length of an interval."],
    ["Uncertainty", `${HINDCAST.draws} seeded runs per scored interval; ${HINDCAST.resamples.toLocaleString()} resamples of whole LGAs for the scores`, "Repeated surveys of one LGA are kept together", "With few LGAs the confidence intervals are themselves approximate."],
  ];
  const tiles: [string, string, string][] = [
    ["Intervals between TF surveys", String(h.intervals.length), `${h.lgas} LGA${h.lgas === 1 ? "" : "s"} with two or more surveys`],
    ["Predicted outright", String(p.n), `${h.tiers.recorded} with rounds recorded, ${h.tiers.surveillance} before a surveillance survey`],
    ["Mean absolute error", p.n ? `${pp(p.mae)} pts` : "—", p.n ? `95% CI ${ci(p.maeCi)}; no change ${pp(p.naiveMae)}; bias ${signed(p.bias)}` : "Needs a known treatment history"],
    ["Correct side of 5%", p.n ? `${p.agree} of ${p.n}` : "—", "Predictions that match the survey's programme decision"],
    ["Within the model's reach", u.n ? `${u.consistent} of ${u.n}` : "—", "Intervals with rounds unknown"],
  ];

  return (
    <div className="space-y-4">
      <p className="max-w-4xl text-[11px] leading-relaxed text-muted-foreground">A model that is to be trusted with the next survey should be able to reproduce the last one. Here the model is started at each earlier TF survey and run forward to the year of the next survey, which it is not shown. Where the treatment delivered in between is known the prediction is scored against the survey. Where it is not, the survey is compared with the full range the model can produce, and no round count is assumed.</p>

      <div className="flex flex-wrap items-center gap-2 text-[11px]" role="group" aria-label="Model configuration tested">
        <span className="text-muted-foreground">Configuration tested</span>
        {(Object.keys(VARIANT_LABEL) as VariantId[]).map((v) => (
          <button key={v} type="button" aria-pressed={variant === v} onClick={() => setVariant(v)} className={`rounded-md border px-2.5 py-1 ${variant === v ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>{VARIANT_LABEL[v]}{v === "previous" ? " (as the projection is run)" : ""}</button>
        ))}
      </div>

      <div className={`rounded-md border p-3 text-xs leading-relaxed ${GRADE[g].cls}`} role="status" aria-label="Result of the backward check">
        <p className="font-semibold">TF: {GRADE[g].label}</p>
        <p className="mt-1">{verdict.filter(Boolean).join(" ")} {h.intervals.length ? reliance : ""}{u.n ? ` Entering the actual MDA rounds for the ${u.n} unknown interval${u.n === 1 ? "" : "s"} turns each of them into a scored test.` : ""}</p>
        {tt.n > 0 && <p className="mt-2"><span className="font-semibold">TT: {GRADE[h.tt.grade].label}.</span> {tt.n} TT result{tt.n === 1 ? "" : "s"} were predicted from the earlier TT surveys in the same LGA ({h.tt.trend} from the trend, {h.tt.carried} by carrying the previous value forward). Mean absolute error {pp(tt.mae, 2)} points against {pp(tt.naiveMae, 2)} for the previous value alone; {tt.agree} of {tt.n} on the correct side of 0.2%.{tt.skill != null && tt.skill < 0 ? " The trend did not improve on the previous survey value." : ""}</p>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, sub]) => <div key={label} className="rounded-lg border p-2.5"><p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p><p className="text-[10px] leading-snug text-muted-foreground">{sub}</p></div>)}
      </div>

      <figure className="min-w-0 space-y-2">
        <div className="grid gap-3 lg:grid-cols-2">
          {h.intervals.length > 0 && (
            <Panel tag="A" title="TF: model against survey" note="A point on the diagonal is an exact prediction. Shaded corners are the same side of 5%. A bar is the model's range where rounds are unknown; it reproduces the survey when it crosses the diagonal.">
              <Agreement label="Model TF against surveyed TF for every interval between surveys" max={tfMax} ticks={[0, 1, 2.5, 5, 10, 20, 30, 50]} threshold={TF_THRESHOLD} unit="TF %">
                {(x, y) => h.intervals.map((iv) => {
                  const v = iv.variants[variant];
                  if (v.predicted == null) return (
                    <g key={iv.id}>
                      <line x1={x(v.low)} x2={x(v.high)} y1={y(iv.observed)} y2={y(iv.observed)} stroke={v.consistent ? C.ok : C.miss} strokeWidth={3} strokeOpacity={0.55} strokeLinecap="round"><title>{`${iv.lga} ${yy(iv)}: survey ${pc(iv.observed)}, model ${pc(v.low)} to ${pc(v.high)}`}</title></line>
                      <path transform={`translate(${x(v.impliedTf)} ${y(iv.observed)})`} d="M0,-4 L4,0 L0,4 L-4,0 Z" fill="hsl(var(--background))" stroke={v.consistent ? C.ok : C.miss} strokeWidth={1.5} />
                    </g>
                  );
                  return (
                    <g key={iv.id}>
                      <line x1={x(v.pi?.q025 ?? v.predicted)} x2={x(v.pi?.q975 ?? v.predicted)} y1={y(iv.observed)} y2={y(iv.observed)} stroke={C[iv.tier]} strokeWidth={1.25} />
                      <circle cx={x(v.predicted)} cy={y(iv.observed)} r={4.5} fill={C[iv.tier]} stroke="hsl(var(--background))" strokeWidth={1.25}><title>{`${iv.lga} ${yy(iv)}: predicted ${pc(v.predicted)}, survey ${pc(iv.observed)}`}</title></circle>
                    </g>
                  );
                })}
              </Agreement>
            </Panel>
          )}
          {h.tt.checks.length > 0 && (
            <Panel tag="B" title="TT: predicted from earlier surveys against survey" note="Each TT survey after the first, predicted from those before it by the rule the dashboard uses to project TT.">
              <Agreement label="Predicted TT against surveyed TT" max={ttMax} ticks={[0, 0.05, 0.2, 0.5, 1, 2, 3]} threshold={TT_THRESHOLD} unit="TT %">
                {(x, y) => h.tt.checks.map((c) => <circle key={c.id} cx={x(c.predicted)} cy={y(c.observed)} r={4} fill={C[c.rule]} fillOpacity={0.85} stroke="hsl(var(--background))" strokeWidth={1}><title>{`${c.lga} ${c.year}: predicted ${pc(c.predicted, 2)}, survey ${pc(c.observed, 2)}`}</title></circle>)}
              </Agreement>
            </Panel>
          )}
          {h.intervals.length > 0 && (
            <Panel wide tag="C" title={`Replay for ${selected.lga}`} note={mine.length ? "Shaded: every course the model allows between no treatment (upper edge) and a round each year (lower edge). Solid line: scored prediction. Dotted line: the run closest to the survey, shown for reference." : undefined}>
              {mine.length ? <Replay lga={selected.lga} intervals={mine} variant={variant} /> : <p className="p-4 text-xs text-muted-foreground">{selected.lga} has fewer than two TF surveys, so there is no interval to replay. Select another LGA in the table below.</p>}
            </Panel>
          )}
          {h.intervals.length > 0 && (
            <Panel wide tag="D" title="Every interval: what the model can produce and what the survey found" note={h.intervals.length > 44 ? `First 44 of ${h.intervals.length} intervals; all are in the table below.` : undefined}>
              <Reach intervals={h.intervals} variant={variant} />
            </Panel>
          )}
          {p.n > 0 && (
            <Panel tag="E" title="Model against simple forecasts" note="Marker: mean absolute error on the scored intervals. Line: its 95% confidence interval. Dashed line: the no-change forecast. Overlapping lines mean the forecasts cannot be told apart.">
              <Forest h={h} variant={variant} />
            </Panel>
          )}
          {p.n > 0 && p.cover && (
            <Panel tag="F" title="Are the prediction ranges honest?" note={`Survey results inside the model's prediction intervals, ${VARIANT_LABEL[variant].toLowerCase()}. Bars below the dashed lines mean the ranges are too narrow. Mean width of the 95% range: ${pp(p.cover.width95)} points.`}>
              <Coverage s={p} />
            </Panel>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
          <Key color={C.recorded}>Predicted, rounds recorded</Key>
          <Key color={C.surveillance}>Predicted, no treatment before a surveillance survey</Key>
          <Key color={C.ok} shape="bar">Rounds unknown, survey within the model's range</Key>
          <Key color={C.miss} shape="bar">Rounds unknown, survey outside it</Key>
          <Key color={INK} shape="ring">Survey result</Key>
          <Key color={C.trend}>TT from trend</Key>
          <Key color={C.carried}>TT carried forward</Key>
        </div>
        <figcaption className="max-w-4xl text-[11px] leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Backward check of the model against {h.intervals.length} interval{h.intervals.length === 1 ? "" : "s"} between TF surveys in {h.lgas} LGA{h.lgas === 1 ? "" : "s"}.</span> Axes in A, B and D are on a square-root scale so that values near the thresholds can be read. Horizontal lines through the points in A are 95% prediction intervals. Past rounds are run at {HINDCAST.uptake}% uptake ({HINDCAST.uptakeRange[0]}–{HINDCAST.uptakeRange[1]}% for the range), with the last round six months before the later survey. Whiskers on survey results are the reported confidence interval, or ±{ENSEMBLE.tfSpreadUnreported * 100}% of the value where none was reported.</figcaption>
      </figure>

      <div>
        <h6 className="text-xs font-semibold">Scores</h6>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs" aria-label="Scores of the backward check">
            <thead><tr><th className="text-left">Forecast</th><th className="text-right">Predictions</th><th className="text-right">Mean abs. error (95% CI)</th><th className="text-right">Bias</th><th className="text-right">Difference from no change (95% CI)</th><th className="text-right">Correct side of threshold</th><th className="text-right">Inside 95% range</th><th className="text-left">Reading</th></tr></thead>
            <tbody>
              {VARIANTS.map((v) => { const s = h.point[v]; return (
                <tr key={v} className={v === variant ? "bg-primary/5" : undefined}><td>TF · model, {VARIANT_LABEL[v].toLowerCase()}</td><td className="text-right tabular-nums">{s.n}</td><td className="whitespace-nowrap text-right tabular-nums">{pp(s.mae, 2)} ({ci(s.maeCi, 2)})</td><td className="text-right tabular-nums">{signed(s.bias)}</td><td className="whitespace-nowrap text-right tabular-nums">{s.vsNoChange ? `${signed(s.vsNoChange.value, 2)} (${signed(s.vsNoChange.low, 2)} to ${signed(s.vsNoChange.high, 2)})` : "—"}</td><td className="text-right tabular-nums">{s.n ? `${s.agree} of ${s.n}` : "—"}</td><td className="text-right tabular-nums">{s.cover ? `${s.cover.p95} of ${s.n}` : "—"}</td><td>{GRADE[h.grade[v]].label}</td></tr>
              ); })}
              {p.n > 0 && BASELINES.map((b) => { const s = h.baselines[b]; return (
                <tr key={b}><td>TF · {BASELINE_LABEL[b].toLowerCase()}{b === h.bestBaseline ? " (closest simple forecast)" : ""}</td><td className="text-right tabular-nums">{s.n}</td><td className="whitespace-nowrap text-right tabular-nums">{pp(s.mae, 2)} ({ci(s.maeCi, 2)})</td><td className="text-right tabular-nums">{signed(s.bias)}</td><td className="whitespace-nowrap text-right tabular-nums">{b === "nochange" || !s.vsNoChange ? "—" : `${signed(s.vsNoChange.value, 2)} (${signed(s.vsNoChange.low, 2)} to ${signed(s.vsNoChange.high, 2)})`}</td><td className="text-right tabular-nums">{s.n ? `${s.agree} of ${s.n}` : "—"}</td><td className="text-right tabular-nums">—</td><td className="text-muted-foreground">Benchmark; needs no model</td></tr>
              ); })}
              <tr><td>TT · rule used for the TT outlook</td><td className="text-right tabular-nums">{tt.n}</td><td className="whitespace-nowrap text-right tabular-nums">{pp(tt.mae, 2)} ({ci(tt.maeCi, 2)})</td><td className="text-right tabular-nums">{signed(tt.bias, 2)}</td><td className="whitespace-nowrap text-right tabular-nums">{tt.vsNoChange ? `${signed(tt.vsNoChange.value, 2)} (${signed(tt.vsNoChange.low, 2)} to ${signed(tt.vsNoChange.high, 2)})` : "—"}</td><td className="text-right tabular-nums">{tt.n ? `${tt.agree} of ${tt.n}` : "—"}</td><td className="text-right tabular-nums">—</td><td>{GRADE[h.tt.grade].label}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-[10px] leading-snug text-muted-foreground">Errors are in percentage points. Bias is forecast minus survey, so a positive value means the forecast was too high. A negative difference from no change favours the forecast; where its interval includes zero the two cannot be told apart. Confidence intervals come from resampling whole LGAs.{h.trendFallbacks > 0 ? ` For ${h.trendFallbacks} of ${p.n} scored intervals there was no earlier pair of surveys, so the trend forecast falls back to no change there.` : ""} Reliance criteria, fixed before the comparison was read: at least {HINDCAST.minTests} scored predictions; an error whose difference from the no-change forecast lies wholly below zero; no simple forecast with a smaller error; and at least {HINDCAST.minAgreement * 100}% of predictions on the correct side of the threshold. All three read as supported; either of the last two alone as partly supported.</p>
      </div>

      {h.rises.length > 0 && (
        <div>
          <h6 className="text-xs font-semibold">Rises in TF between surveys: what the model needs in order to reproduce them</h6>
          <div className="mt-1 overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs" aria-label="Conditions under which the model reproduces a rise in TF">
              <thead><tr><th className="text-left">LGA</th><th className="text-left">Surveys</th><th className="text-right">TF at start</th><th className="text-right">TF found</th><th className="text-right">First survey</th><th className="text-left">Return of transmission needed</th><th className="text-left">Treatment compatible with the rise</th></tr></thead>
              <tbody>{h.rises.map((r) => { const [need, rounds] = riseText(r), iv = r.interval; return (
                <tr key={iv.id} className={`cursor-pointer ${iv.key === selected.key ? "bg-primary/10" : "hover:bg-muted/50"}`} onClick={() => onSelect(iv.key)}>
                  <td><span className="font-semibold">{iv.lga}</span><span className="block text-[10px] text-muted-foreground">{iv.state}</span></td>
                  <td className="whitespace-nowrap">{iv.from.survey_year} → {iv.to.survey_year}</td>
                  <td className="text-right tabular-nums">{pc(iv.from.tf_prevalence!)}</td>
                  <td className="text-right tabular-nums font-semibold">{pc(iv.observed)}</td>
                  <td className="text-right tabular-nums">{pc(iv.firstTf)}</td>
                  <td className={r.minReturn == null ? "text-rose-700 dark:text-rose-400" : undefined}>{need}</td>
                  <td>{rounds}</td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
          <p className="mt-1 text-[10px] leading-snug text-muted-foreground">A model calibrated to the previous survey holds TF at or below that level and cannot produce a rise. With the return of transmission left open the model can, and this table states how far transmission must have returned towards the level of the LGA's first survey, and how little treatment the interval can have contained, for the rise to be reached. These are conditions, not findings: the return is not estimated from the survey being reproduced, so the table shows that a rise is within the model's reach, not that the model would have predicted it.</p>
        </div>
      )}

      {h.intervals.length > 0 && (
        <div>
          <h6 className="text-xs font-semibold">Interval by interval</h6>
          <div className="mt-1 overflow-x-auto">
            <table className="w-full min-w-[980px] text-xs" aria-label="Backward check by interval">
              <thead><tr><th className="text-left">LGA</th><th className="text-left">Surveys</th><th className="text-right">TF at start</th><th className="text-right">TF found</th><th className="text-left">Treatment between</th><th className="text-right">Model range</th><th className="text-right">Predicted</th><th className="text-right">95% prediction range</th><th className="text-right">Error</th><th className="text-right">Rounds that fit best</th><th className="text-left">Result</th></tr></thead>
              <tbody>{pager.pageRows.map((iv) => { const v = iv.variants[variant]; const good = v.predicted != null ? v.thresholdAgree : v.consistent; return (
                <tr key={iv.id} className={`cursor-pointer ${iv.key === selected.key ? "bg-primary/10" : "hover:bg-muted/50"}`} onClick={() => onSelect(iv.key)}>
                  <td><span className="font-semibold">{iv.lga}</span><span className="block text-[10px] text-muted-foreground">{iv.state}</span></td>
                  <td className="whitespace-nowrap">{iv.from.survey_year} → {iv.to.survey_year}</td>
                  <td className="text-right tabular-nums">{pc(iv.from.tf_prevalence!)}</td>
                  <td className="text-right tabular-nums font-semibold">{pc(iv.observed)}</td>
                  <td className={iv.tier === "unknown" ? "text-amber-700 dark:text-amber-400" : undefined}>{treatment(iv)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{pc(v.low)} – {pc(v.high)}</td>
                  <td className="text-right tabular-nums">{v.predicted == null ? "—" : pc(v.predicted)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{v.pi ? `${pc(v.pi.q025)} – ${pc(v.pi.q975)}` : "—"}</td>
                  <td className="text-right tabular-nums">{signed(v.error)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{v.impliedRounds} of {iv.maxRounds}<span className="block text-[10px] text-muted-foreground">WHO reference {iv.whoReference}</span></td>
                  <td className={good ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>{v.predicted != null ? (v.thresholdAgree ? "Correct side of 5%" : "Wrong side of 5%") : v.consistent ? "Within the model's range" : "Not reproduced"}{v.predicted != null && v.pi && <span className="block text-[10px] text-muted-foreground">Survey {v.consistent ? "inside" : "outside"} the 95% range</span>}</td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
          <TablePagination page={pager.page} pageSize={pager.pageSize} total={h.intervals.length} onPage={pager.setPage} />
          <p className="text-[10px] leading-snug text-muted-foreground">“Rounds that fit best” is the whole number of yearly rounds at {HINDCAST.uptake}% uptake that brings the model closest to the survey. It is a diagnostic to set beside programme records. It is not saved, is not treated as the number delivered and does not feed any projection.</p>
        </div>
      )}

      <div>
        <h6 className="text-xs font-semibold">Assumptions made in the backward check</h6>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs" aria-label="Assumptions of the backward check">
            <thead><tr><th className="text-left">Assumption</th><th className="text-left">Value used</th><th className="text-left">Basis</th><th className="text-left">If it is wrong</th></tr></thead>
            <tbody>{assumptions.map(([a, v, b, e]) => <tr key={a} className="align-top"><td className="font-semibold">{a}</td><td>{v}</td><td className="text-muted-foreground">{b}</td><td className="text-muted-foreground">{e}</td></tr>)}</tbody>
          </table>
        </div>
      </div>

      <div className="text-[11px] leading-relaxed text-muted-foreground">
        <h6 className="text-xs font-semibold text-foreground">What this check can and cannot show</h6>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>Only intervals with a known treatment history test accuracy. Where rounds are unknown, the comparison shows whether the survey result was attainable; the range is wide, so passing it is weak evidence and failing it is strong evidence.</li>
          <li>No treatment is taken for intervals that end in a surveillance survey, because WHO schedules that survey at least two years after MDA stops. Where rounds were in fact delivered, entering them replaces this reading.</li>
          <li>Uptake in past rounds is not on record. {HINDCAST.uptake}% is applied, with {HINDCAST.uptakeRange[0]}–{HINDCAST.uptakeRange[1]}% for the range; the supervision checklist describes the current campaign only.</li>
          <li>“Calibrated to the previous survey” treats that survey as a settled level and therefore cannot produce a rise. The forward projection does the same unless the calibration above finds that the latest interval requires a higher level. “Transmission fixed at the first survey” allows TF to return towards its first surveyed level once treatment stops; it assumes the first survey was itself a settled level, which does not hold where it followed earlier rounds.</li>
          <li>“Return towards the first survey left open” does not choose between the two. Its prediction ranges are correspondingly wide, so a survey falling inside them is weak evidence. Where it reproduces a rise, it does so only under the conditions listed in the table of rises.</li>
          <li>A model that does no better than assuming no change has not been shown to forecast. Its use is then in comparing scenarios on a common footing, not in stating what the next survey will find.</li>
          <li>Surveys are dated by year. A result is counted as reproduced when the model's range meets the survey's confidence interval, or ±{ENSEMBLE.tfSpreadUnreported * 100}% of its value where none was reported.</li>
          <li>TT is checked against the rule used for the TT outlook, not the transmission model, which does not represent TT.</li>
        </ul>
      </div>
    </div>
  );
}
