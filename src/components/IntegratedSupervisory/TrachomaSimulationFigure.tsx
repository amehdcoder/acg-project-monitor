import { useEffect, useId, useState, type ReactNode } from "react";
import { TF_THRESHOLD, type LgaFindings } from "@/lib/isc/trachomaAnalysis";
import { MODEL, type TransmissionResult } from "@/lib/isc/trachomaTransmissionModel";
import { buildSimulationFigure, type SimulationFigure } from "@/lib/isc/trachomaSimulationFigure";

/* Data colours. Fixed so that the figure reads the same in light and dark themes. */
const INK = "hsl(var(--foreground))";
const SOFT = "hsl(var(--muted-foreground))";
const RULE = "hsl(var(--border))";
const FAN = ["hsl(258 62% 42%)", "hsl(325 68% 50%)", "hsl(28 95% 58%)"];
const SERIES = { none: SOFT, target: "hsl(172 72% 32%)", i: "hsl(40 95% 58%)", a: "hsl(350 72% 52%)", d: "hsl(262 48% 56%)", prob: ["hsl(190 80% 42%)", "hsl(150 62% 42%)"] };
/* Diverging ramp centred on the 5% threshold: blue below, yellow at, red above. */
const RAMP: [number, number, number][] = [[213, 62, 40], [197, 58, 52], [165, 46, 60], [82, 58, 66], [50, 95, 68], [32, 95, 60], [14, 85, 54], [-8, 72, 42], [-20, 76, 28]];
function ramp(t: number): string {
  const p = Math.min(1, Math.max(0, t)) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(p)), f = p - k;
  const [a, b] = [RAMP[k], RAMP[k + 1]];
  const mix = (j: number) => a![j]! + (b![j]! - a![j]!) * f;
  return `hsl(${((mix(0) + 360) % 360).toFixed(0)} ${mix(1).toFixed(0)}% ${mix(2).toFixed(0)}%)`;
}
const heat = (tf: number, max: number) => (tf <= TF_THRESHOLD ? 0.5 * (tf / TF_THRESHOLD) : 0.5 + 0.5 * Math.min(1, (tf - TF_THRESHOLD) / Math.max(1e-6, max - TF_THRESHOLD)));

const W = 560, H = 300, L = 46, T = 16, B = 40;
const months = (week: number) => Math.round((week / 52) * 12);
const p1 = (v: number) => `${v.toFixed(1)}%`;
const line = (xs: number[], ys: number[]) => xs.map((x, k) => `${k ? "L" : "M"}${x.toFixed(1)},${ys[k]!.toFixed(1)}`).join("");
const ribbon = (xs: number[], upper: number[], lower: number[]) => `${line(xs, upper)}${xs.map((_, k) => `L${xs[xs.length - 1 - k]!.toFixed(1)},${lower[lower.length - 1 - k]!.toFixed(1)}`).join("")}Z`;

function Panel({ letter, title, note, children }: { letter: string; title: string; note: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border bg-card p-3">
      <p className="text-xs font-semibold leading-snug"><span className="mr-1.5 text-sm font-bold">{letter}</span>{title}</p>
      <div className="mt-1 overflow-x-auto">{children}</div>
      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{note}</p>
    </div>
  );
}

/** Shared time axis: months from the current round, rounds and impact survey marked. */
function TimeAxes({ f, right, top, format, label, children }: { f: SimulationFigure; right: number; top: number; format: (v: number) => string; label: string; children: (x: (w: number) => number, y: (v: number) => number) => ReactNode }) {
  const r = f.result;
  const x = (w: number) => L + (w / r.horizonWeeks) * (W - L - right);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const every = r.horizonWeeks > 208 ? 52 : 26;
  const xTicks = Array.from({ length: Math.floor(r.horizonWeeks / every) + 1 }, (_, k) => k * every);
  return (
    <>
      {[0, 0.25, 0.5, 0.75, 1].map((q) => (
        <g key={q}>
          <line x1={L} x2={W - right} y1={y(top * q)} y2={y(top * q)} stroke={RULE} strokeWidth={q ? 0.75 : 1} />
          <text x={L - 6} y={y(top * q) + 3} textAnchor="end" fontSize={10} fill={SOFT}>{format(top * q)}</text>
        </g>
      ))}
      {xTicks.map((w) => <text key={w} x={x(w)} y={H - B + 14} textAnchor="middle" fontSize={10} fill={SOFT}>{months(w)}</text>)}
      <text x={(L + W - right) / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={SOFT}>Months from the current round</text>
      <text transform={`translate(11 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>{label}</text>
      {children(x, y)}
      {r.roundWeeks.map((w) => <path key={w} d={`M${x(w) - 4},${T - 8} h8 l-4,7 z`} fill={INK} fillOpacity={0.75} />)}
      <line x1={x(r.impactWeek)} x2={x(r.impactWeek)} y1={T} y2={H - B} stroke={INK} strokeOpacity={0.55} strokeDasharray="1 3" strokeLinecap="round" />
    </>
  );
}

function Fan({ f }: { f: SimulationFigure }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const r = f.result;
  const [none, , target] = r.scenarios;
  const top = Math.max(TF_THRESHOLD * 1.6, ...f.bands[0]!.high, ...none!.points.map((p) => p.tf)) * 1.06;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[460px]" role="img" aria-label={`Range of simulated TF in ${r.lga} from ${f.draws} runs`}>
      <defs>
        <linearGradient id={`fan${id}`} x1="0" x2="1" y1="0" y2="0">{FAN.map((c, k) => <stop key={c} offset={k / (FAN.length - 1)} stopColor={c} />)}</linearGradient>
      </defs>
      <TimeAxes f={f} right={14} top={top} format={(v) => `${v.toFixed(v < 10 ? 1 : 0)}%`} label="TF prevalence, children 1–9">
        {(x, y) => {
          const xs = f.weeks.map(x);
          return (
            <>
              <rect x={L} y={y(TF_THRESHOLD)} width={W - 14 - L} height={y(0) - y(TF_THRESHOLD)} fill={SERIES.target} fillOpacity={0.07} />
              {f.bands.map((b, k) => <path key={b.level} d={ribbon(xs, b.high.map(y), b.low.map(y))} fill={`url(#fan${id})`} fillOpacity={[0.2, 0.34, 0.55][k]} />)}
              <path d={line(none!.points.map((p) => x(p.week)), none!.points.map((p) => y(p.tf)))} fill="none" stroke={SERIES.none} strokeWidth={1.25} strokeDasharray="4 4" />
              {f.markers.target && <path d={line(target!.points.map((p) => x(p.week)), target!.points.map((p) => y(p.tf)))} fill="none" stroke={SERIES.target} strokeWidth={1.75} strokeLinejoin="round" />}
              <path d={line(xs, f.median.map(y))} fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" />
              <line x1={L} x2={W - 14} y1={y(TF_THRESHOLD)} y2={y(TF_THRESHOLD)} stroke={SERIES.a} strokeDasharray="6 4" strokeWidth={1.25} />
              <line x1={x(r.impactWeek)} x2={x(r.impactWeek)} y1={y(f.impact.high)} y2={y(f.impact.low)} stroke={INK} strokeWidth={2} />
              <circle cx={x(r.impactWeek)} cy={y(f.impact.median)} r={4} fill="hsl(var(--background))" stroke={INK} strokeWidth={2} />
              <text x={x(r.impactWeek) + 7} y={Math.max(T + 9, y(f.impact.high) - 4)} fontSize={9} fill={INK}>Impact survey {p1(f.impact.median)}</text>
            </>
          );
        }}
      </TimeAxes>
    </svg>
  );
}

function Surface({ f }: { f: SimulationFigure }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { uptake, reduction, tf, max } = f.surface;
  const right = 74, pw = W - L - right, ph = H - T - B;
  const cw = pw / uptake.length, ch = ph / reduction.length;
  const cx = (c: number) => L + c * cw, cy = (k: number) => T + ph - (k + 1) * ch;
  const stepU = uptake[1]! - uptake[0]!, stepR = reduction[1]! - reduction[0]!;
  const px = (v: number) => Math.min(L + pw - 5, Math.max(L + 5, L + ((v - (uptake[0]! - stepU / 2)) / (uptake.length * stepU)) * pw));
  const py = (v: number) => Math.min(T + ph - 5, Math.max(T + 5, T + ph - ((v + stepR / 2) / (reduction.length * stepR)) * ph));
  const below = (k: number, c: number) => tf[k]![c]! < TF_THRESHOLD;
  const edges: string[] = [];
  tf.forEach((row, k) => row.forEach((_, c) => {
    if (c + 1 < row.length && below(k, c) !== below(k, c + 1)) edges.push(`M${cx(c + 1)},${cy(k)}v${ch}`);
    if (k + 1 < tf.length && below(k, c) !== below(k + 1, c)) edges.push(`M${cx(c)},${cy(k)}h${cw}`);
  }));
  const top = Math.max(max, TF_THRESHOLD * 2);
  const bx = W - right + 22, bar = (v: number) => T + ph - heat(v, top) * ph;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[460px]" role="img" aria-label={`TF at the impact survey in ${f.result.lga} by uptake and reduction in transmission`}>
      <defs>
        <linearGradient id={`bar${id}`} x1="0" x2="0" y1="1" y2="0">{RAMP.map((_, k) => <stop key={k} offset={k / (RAMP.length - 1)} stopColor={ramp(k / (RAMP.length - 1))} />)}</linearGradient>
      </defs>
      {tf.map((row, k) => row.map((v, c) => (
        <rect key={`${k}-${c}`} x={cx(c)} y={cy(k)} width={cw + 0.5} height={ch + 0.5} fill={ramp(heat(v, top))}>
          <title>{`Uptake ${uptake[c]}%, transmission reduced by ${reduction[k]}%: TF ${p1(v)}`}</title>
        </rect>
      )))}
      <path d={edges.join("")} fill="none" stroke="hsl(0 0% 100%)" strokeWidth={3.5} strokeLinecap="round" />
      <path d={edges.join("")} fill="none" stroke="hsl(222 47% 11%)" strokeWidth={1.5} strokeLinecap="round" />
      {uptake.map((v, c) => c % 2 === 0 && <text key={v} x={cx(c) + cw / 2} y={H - B + 14} textAnchor="middle" fontSize={10} fill={SOFT}>{v}</text>)}
      {reduction.map((v, k) => k % 2 === 0 && <text key={v} x={L - 6} y={cy(k) + ch / 2 + 3} textAnchor="end" fontSize={10} fill={SOFT}>{v}</text>)}
      <text x={L + pw / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={SOFT}>Azithromycin uptake in every round (%)</text>
      <text transform={`translate(11 ${T + ph / 2}) rotate(-90)`} textAnchor="middle" fontSize={10} fill={SOFT}>Reduction in transmission from F&amp;E (%)</text>
      <circle cx={px(f.markers.current.uptake)} cy={py(0)} r={5} fill="hsl(0 0% 100%)" stroke="hsl(222 47% 11%)" strokeWidth={2} />
      {f.markers.target && <path transform={`translate(${px(f.markers.target.uptake)} ${py(f.markers.target.reduction)})`} d="M0,-6 L6,0 L0,6 L-6,0 Z" fill="hsl(0 0% 100%)" stroke="hsl(222 47% 11%)" strokeWidth={2} />}
      <rect x={bx} y={T} width={12} height={ph} fill={`url(#bar${id})`} stroke={RULE} />
      {[0, TF_THRESHOLD, top].map((v) => (
        <g key={v}>
          <line x1={bx + 12} x2={bx + 16} y1={bar(v)} y2={bar(v)} stroke={SOFT} />
          <text x={bx + 19} y={bar(v) + 3} fontSize={10} fill={v === TF_THRESHOLD ? INK : SOFT} fontWeight={v === TF_THRESHOLD ? 600 : 400}>{v === top ? `≥${v.toFixed(0)}%` : `${v}%`}</text>
        </g>
      ))}
      <text x={bx - 2} y={T - 5} fontSize={9} fill={SOFT}>TF</text>
    </svg>
  );
}

function Compartments({ f }: { f: SimulationFigure }) {
  const pts = f.result.scenarios[1]!.points;
  const total = pts.map((p) => (p.i + p.a + p.d) * 100);
  const top = Math.max(1, ...total) * 1.08;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[460px]" role="img" aria-label={`Share of children in ${f.result.lga} incubating, infected with TF, or with TF after clearance`}>
      <TimeAxes f={f} right={14} top={top} format={(v) => `${v.toFixed(v < 10 ? 1 : 0)}%`} label="Children 1–9 (%)">
        {(x, y) => {
          const xs = pts.map((p) => x(p.week));
          const base = pts.map(() => y(0));
          const a = pts.map((p) => y(p.a * 100)), ad = pts.map((p) => y((p.a + p.d) * 100)), all = total.map(y);
          return (
            <>
              <path d={ribbon(xs, a, base)} fill={SERIES.a} fillOpacity={0.9} />
              <path d={ribbon(xs, ad, a)} fill={SERIES.d} fillOpacity={0.9} />
              <path d={ribbon(xs, all, ad)} fill={SERIES.i} fillOpacity={0.9} />
              <path d={line(xs, ad)} fill="none" stroke={INK} strokeWidth={1.25} />
            </>
          );
        }}
      </TimeAxes>
    </svg>
  );
}

function Probability({ f }: { f: SimulationFigure }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const r = f.result;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[460px]" role="img" aria-label={`Share of simulated runs in ${r.lga} with TF below 5% over time`}>
      <defs>
        <linearGradient id={`pr${id}`} x1="0" x2="0" y1="1" y2="0"><stop offset="0" stopColor={SERIES.prob[0]} stopOpacity={0.25} /><stop offset="1" stopColor={SERIES.prob[1]} stopOpacity={0.85} /></linearGradient>
      </defs>
      <TimeAxes f={f} right={14} top={100} format={(v) => `${v.toFixed(0)}%`} label="Runs with TF below 5%">
        {(x, y) => {
          const xs = f.weeks.map(x), ys = f.pBelow.map(y);
          const lx = x(r.impactWeek), anchor = lx > W * 0.7 ? "end" : "start";
          return (
            <>
              <path d={ribbon(xs, ys, xs.map(() => y(0)))} fill={`url(#pr${id})`} />
              <path d={line(xs, ys)} fill="none" stroke={SERIES.prob[1]} strokeWidth={2} strokeLinejoin="round" />
              <circle cx={lx} cy={y(f.impact.pBelow)} r={4} fill="hsl(var(--background))" stroke={INK} strokeWidth={2} />
              <text x={lx + (anchor === "end" ? -8 : 8)} y={f.impact.pBelow > 80 ? y(f.impact.pBelow) + 18 : y(f.impact.pBelow) - 8} textAnchor={anchor} fontSize={10} fontWeight={600} fill={INK}>{f.impact.pBelow.toFixed(0)}% at the impact survey</text>
            </>
          );
        }}
      </TimeAxes>
    </svg>
  );
}

const Key = ({ color, children, shape = "bar" }: { color: string; children: ReactNode; shape?: "bar" | "line" | "dash" | undefined }) => (
  <span className="inline-flex items-center gap-1">
    <span className={`inline-block w-4 ${shape === "bar" ? "h-2 rounded-sm" : "h-0"} ${shape === "dash" ? "border-t-2 border-dashed" : shape === "line" ? "border-t-2" : ""}`} style={shape === "bar" ? { background: color } : { borderColor: color }} />
    {children}
  </span>
);

export default function TrachomaSimulationFigure({ lga, result }: { lga: LgaFindings; result: TransmissionResult }) {
  const [f, setF] = useState<SimulationFigure | null>(null);
  // The ensemble is run after the section has painted, so choosing an LGA stays immediate.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => { if (live) setF(buildSimulationFigure(lga, result)); }, 0);
    return () => { live = false; clearTimeout(t); };
  }, [lga, result]);

  if (!f) return <div className="flex min-h-[320px] items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground" aria-busy="true">Running the simulation…</div>;
  const r = f.result;
  const fan = `linear-gradient(90deg, ${FAN.join(", ")})`;
  return (
    <figure className="min-w-0 space-y-2" aria-busy={r !== result}>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel letter="A" title="Range of simulated TF under the scheduled rounds" note={`Black line: median of ${f.draws} runs. Shading: central 50%, 80% and 95% of runs. Triangles mark treatment rounds; the dotted line marks the impact survey.`}>
          <Fan f={f} />
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            <Key color={fan}>50 / 80 / 95% of runs</Key>
            <Key color={INK} shape="line">Median</Key>
            <Key color={SERIES.none} shape="dash">No further treatment</Key>
            <Key color={SERIES.a} shape="dash">WHO threshold 5%</Key>
            {f.markers.target && <Key color={SERIES.target} shape="line">F&amp;E targets met</Key>}
          </div>
        </Panel>
        <Panel letter="B" title="TF at the impact survey by uptake and transmission reduction" note={`Outlined boundary: 5% threshold. ○ current programme (${r.inputs.coverage.toFixed(0)}% uptake, present conditions)${f.markers.target ? `; ◇ F&E targets met (${f.markers.target.uptake.toFixed(0)}% uptake, transmission ${f.markers.target.reduction.toFixed(0)}% lower)` : ""}.`}>
          <Surface f={f} />
        </Panel>
        <Panel letter="C" title="Infection and disease states under the scheduled rounds" note="Stacked shares of children. The black line is TF prevalence (infected with TF plus TF after clearance).">
          <Compartments f={f} />
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            <Key color={SERIES.i}>Infected, no signs (I)</Key>
            <Key color={SERIES.d}>TF, infection cleared (D)</Key>
            <Key color={SERIES.a}>Infected with TF (A)</Key>
          </div>
        </Panel>
        <Panel letter="D" title="Likelihood that TF is below 5%" note="Share of runs below the WHO threshold in each month. It falls again after the final round where transmission conditions are unchanged.">
          <Probability f={f} />
        </Panel>
      </div>
      <figcaption className="max-w-4xl text-[11px] leading-relaxed text-muted-foreground">
        <strong className="text-foreground">Figure. Simulated course of TF in {r.lga}, {r.state}.</strong>{" "}
        Each of the {f.draws} runs draws a starting TF between {p1(f.tfRange.low)} and {p1(f.tfRange.high)} ({f.tfRange.basis}), uptake from the checklist estimate and its confidence interval ({r.inputs.coverageLow.toFixed(0)}–{r.inputs.coverageHigh.toFixed(0)}%), and azithromycin efficacy between {MODEL.efficacyRange[0] * 100}% and {MODEL.efficacyRange[1] * 100}%; the model is recalibrated and simulated for each draw. At the impact survey in month {months(r.impactWeek)} the median is {p1(f.impact.median)} (95% of runs {p1(f.impact.low)}–{p1(f.impact.high)}) and {f.impact.pBelow.toFixed(0)}% of runs are below 5%. Panel B holds the starting TF and efficacy at their central values and varies uptake and transmission only. The ranges describe uncertainty in these three inputs; they do not cover uncertainty in the model's structure or its fixed natural-history values.
      </figcaption>
    </figure>
  );
}
