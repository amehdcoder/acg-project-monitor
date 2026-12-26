import type { ReactNode } from "react";
import { MODEL, type TransmissionResult } from "@/lib/isc/trachomaTransmissionModel";

const INK = "hsl(var(--foreground))";
const SOFT = "hsl(var(--muted-foreground))";
const TREAT = "hsl(var(--primary))";
const FEED = "hsl(172 72% 32%)";
const STATES = [
  { id: "S", name: "Susceptible", tag: "no infection, no signs", color: "hsl(210 72% 46%)" },
  { id: "I", name: "Infected, incubating", tag: "infectious, no signs", color: "hsl(36 92% 46%)" },
  { id: "A", name: "Infected with TF", tag: "infectious, counted as TF", color: "hsl(350 72% 52%)" },
  { id: "D", name: "TF after clearance", tag: "not infectious, counted as TF", color: "hsl(262 48% 56%)" },
] as const;
const MATH = { fontFamily: "'Cambria Math', 'STIX Two Math', 'Times New Roman', serif" };
const pct = (v: number | null, digits = 0) => (v == null ? null : `${v.toFixed(digits)}%`);

/** Flow diagram of the model: states, rates, treatment pulses and the checklist quantities that set them. */
export function ModelDiagram({ r }: { r: TransmissionResult }) {
  const W = 880, H = 452, bw = 130, bh = 62, y0 = 150, mid = y0 + bh / 2;
  const xs = [60, 266, 472, 678];
  const cx = xs.map((x) => x + bw / 2);
  const c = r.inputs.conditions;
  const rate = ["λ", "σ", "γ"];
  const flies = pct(c.flies), od = pct(c.openDefecation);
  const inputs: { x: number; title: string; lines: string[] }[] = [
    { x: 20, title: "Facial cleanliness", lines: [pct(c.cleanFace) ? `clean faces p = ${pct(c.cleanFace)}` : "clean faces p: not observed"] },
    { x: 208, title: "Flies and sanitation", lines: [flies ? `flies on faces f = ${flies}` : od ? `f not observed; o used in its place` : "flies on faces f: not observed", od ? `open defecation o = ${od}` : "open defecation o: not observed"] },
    { x: 396, title: "Water supply", lines: [pct(c.unimprovedWater) ? `unimproved water w = ${pct(c.unimprovedWater)}` : "unimproved water w: not observed"] },
  ];
  const iw = 176, iy = 372, ih = 58, pill = { x: 176, y: 296, w: 240, h: 40 };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[720px] max-w-5xl" role="img" aria-label="Flow diagram of the transmission model: four states of children aged 1 to 9, the rates between them, azithromycin treatment rounds, and the facial cleanliness, sanitation and water inputs that set transmission">
      <defs>
        {([["ink", INK], ["treat", TREAT], ["soft", SOFT]] as const).map(([id, fill]) => (
          <marker key={id} id={`tms-${id}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={fill} /></marker>
        ))}
      </defs>

      {/* Mass treatment */}
      <rect x={190} y={14} width={490} height={50} rx={6} fill={TREAT} fillOpacity={0.08} stroke={TREAT} strokeOpacity={0.6} />
      <text x={435} y={34} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={INK}>Azithromycin mass treatment, {r.rounds} yearly round{r.rounds === 1 ? "" : "s"}</text>
      <text x={435} y={52} textAnchor="middle" fontSize={10.5} fill={SOFT}>
        uptake <tspan style={MATH} fontStyle="italic">c</tspan> = {r.inputs.coverage.toFixed(0)}%{r.inputs.coverageBasis === "target" ? " (assumed)" : ""} · efficacy <tspan style={MATH} fontStyle="italic">e</tspan> = {MODEL.efficacy * 100}%
      </text>
      {[[1, 0], [2, 3]].map(([from, to]) => {
        const m = (cx[from!]! + cx[to!]!) / 2;
        return (
          <g key={from}>
            <path d={`M${cx[from!]},${y0} V110 H${cx[to!]} V${y0 - 4}`} fill="none" stroke={TREAT} strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#tms-treat)" />
            <line x1={m} x2={m} y1={64} y2={107} stroke={SOFT} strokeDasharray="1.5 3" />
            <circle cx={m} cy={110} r={3} fill={TREAT} />
            <text x={m + 8} y={102} fontSize={12} fill={TREAT} style={MATH} fontStyle="italic">c e</text>
          </g>
        );
      })}

      {/* States and flows */}
      <line x1={16} x2={xs[0]! - 4} y1={mid} y2={mid} stroke={INK} markerEnd="url(#tms-ink)" />
      <text x={36} y={mid - 8} textAnchor="middle" fontSize={13} fill={INK} style={MATH} fontStyle="italic">μ</text>
      {STATES.map((s, k) => (
        <g key={s.id}>
          <rect x={xs[k]} y={y0} width={bw} height={bh} rx={7} fill={s.color} fillOpacity={0.12} stroke={s.color} strokeWidth={1.5} />
          <text x={cx[k]} y={y0 + 23} textAnchor="middle" fontSize={19} fontWeight={600} fill={INK} style={MATH} fontStyle="italic">{s.id}</text>
          <text x={cx[k]} y={y0 + 39} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={INK}>{s.name}</text>
          <text x={cx[k]} y={y0 + 53} textAnchor="middle" fontSize={8.5} fill={SOFT}>{s.tag}</text>
          {k < 3 && <>
            <line x1={xs[k]! + bw + 2} x2={xs[k + 1]! - 4} y1={mid} y2={mid} stroke={INK} strokeWidth={1.25} markerEnd="url(#tms-ink)" />
            <text x={(xs[k]! + bw + xs[k + 1]!) / 2} y={mid - 8} textAnchor="middle" fontSize={14} fill={INK} style={MATH} fontStyle="italic">{rate[k]}</text>
          </>}
          <line x1={cx[k]! + 40} x2={cx[k]! + 40} y1={y0 + bh} y2={y0 + bh + 24} stroke={INK} markerEnd="url(#tms-ink)" />
          <text x={cx[k]! + 48} y={y0 + bh + 20} fontSize={13} fill={INK} style={MATH} fontStyle="italic">μ</text>
        </g>
      ))}
      <path d={`M${cx[3]! - 25},${y0 + bh} V268 H${cx[0]! - 25} V${y0 + bh + 4}`} fill="none" stroke={INK} strokeWidth={1.25} markerEnd="url(#tms-ink)" />
      <text x={540} y={262} textAnchor="middle" fontSize={14} fill={INK} style={MATH} fontStyle="italic">ρ</text>

      {/* Transmission coefficient and the checklist quantities behind it */}
      <line x1={228} x2={228} y1={pill.y} y2={mid + 5} stroke={SOFT} strokeDasharray="1.5 3" markerEnd="url(#tms-soft)" />
      <rect x={pill.x} y={pill.y} width={pill.w} height={pill.h} rx={pill.h / 2} fill="hsl(var(--muted))" stroke={SOFT} strokeOpacity={0.6} />
      <text x={pill.x + pill.w / 2} y={pill.y + 17} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK}>Force of infection <tspan style={MATH} fontStyle="italic" fontWeight={400}>λ = β(I + A)</tspan></text>
      <text x={pill.x + pill.w / 2} y={pill.y + 31} textAnchor="middle" fontSize={9.5} fill={SOFT}><tspan style={MATH} fontStyle="italic">β</tspan> scaled by <tspan style={MATH} fontStyle="italic">m(p, f, w)</tspan> in the F&E scenario</text>
      <path d={`M${inputs[0]!.x + iw / 2},${iy} V${pill.y + pill.h / 2} H${pill.x - 4}`} fill="none" stroke={SOFT} strokeDasharray="1.5 3" markerEnd="url(#tms-soft)" />
      <line x1={inputs[1]!.x + iw / 2} x2={inputs[1]!.x + iw / 2} y1={iy} y2={pill.y + pill.h + 4} stroke={SOFT} strokeDasharray="1.5 3" markerEnd="url(#tms-soft)" />
      <path d={`M${inputs[2]!.x + iw / 2},${iy} V${pill.y + pill.h / 2} H${pill.x + pill.w + 4}`} fill="none" stroke={SOFT} strokeDasharray="1.5 3" markerEnd="url(#tms-soft)" />
      {inputs.map((b) => (
        <g key={b.title}>
          <rect x={b.x} y={iy} width={iw} height={ih} rx={6} fill={FEED} fillOpacity={0.1} stroke={FEED} strokeOpacity={0.7} />
          <text x={b.x + iw / 2} y={iy + 18} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK}>{b.title}</text>
          {b.lines.map((line, k) => <text key={line} x={b.x + iw / 2} y={iy + 33 + k * 13} textAnchor="middle" fontSize={9.5} fill={SOFT}>{line}</text>)}
        </g>
      ))}
      <text x={20} y={H - 6} fontSize={9.5} fill={SOFT}>Shaded inputs are estimated from the household interviews and child observations in the supervision checklist.</text>

      {/* Key */}
      <g fontSize={9.5} fill={SOFT}>
        <line x1={610} x2={640} y1={306} y2={306} stroke={INK} strokeWidth={1.25} markerEnd="url(#tms-ink)" />
        <text x={650} y={309}>Movement between states (rate per week)</text>
        <line x1={610} x2={640} y1={326} y2={326} stroke={TREAT} strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#tms-treat)" />
        <text x={650} y={329}>Transfer at each treatment round</text>
        <line x1={610} x2={640} y1={346} y2={346} stroke={SOFT} strokeDasharray="1.5 3" markerEnd="url(#tms-soft)" />
        <text x={650} y={349}>Quantity that sets or modifies a rate</text>
        <rect x={610} y={359} width={30} height={14} rx={3} fill={FEED} fillOpacity={0.1} stroke={FEED} strokeOpacity={0.7} />
        <text x={650} y={369}>Estimated from the checklist feed</text>
      </g>
    </svg>
  );
}

/** Occupancy of each state at the calibrated equilibrium from which the run starts. */
export function StartingState({ r }: { r: TransmissionResult }) {
  const c = r.calibration.state;
  const v = [c.s, c.i, c.a, c.d];
  const share = (x: number) => `${(x * 100).toFixed(1)}%`;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] max-w-3xl text-xs" aria-label={`Starting state of the model for ${r.lga}`}>
        <caption className="pb-1 text-left text-[11px] text-muted-foreground">Table. Share of children aged 1–9 in each state at the start of the run for {r.lga} (endemic equilibrium fitted to the starting TF).</caption>
        <thead><tr><th className="text-left">Symbol</th><th className="text-left">State</th><th className="text-left">Infection and signs</th><th className="text-right">Share at t = 0</th></tr></thead>
        <tbody>
          {STATES.map((s, k) => (
            <tr key={s.id}>
              <td><span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: s.color }} /><i style={MATH}>{s.id}</i></td>
              <td>{s.name}</td><td className="text-muted-foreground">{s.tag}</td>
              <td className="text-right tabular-nums font-semibold">{share(v[k]!)}</td>
            </tr>
          ))}
          <tr className="border-t"><td><i style={MATH}>A + D</i></td><td>TF prevalence</td><td className="text-muted-foreground">what a survey grader records</td><td className="text-right tabular-nums font-semibold">{share(c.a + c.d)}</td></tr>
          <tr><td><i style={MATH}>I + A</i></td><td>Infection prevalence</td><td className="text-muted-foreground">children able to transmit</td><td className="text-right tabular-nums font-semibold">{share(c.i + c.a)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

const Frac = ({ n, d }: { n: ReactNode; d: ReactNode }) => (
  <span className="mx-1 inline-flex flex-col items-center align-middle leading-tight"><span className="border-b border-current px-1">{n}</span><span className="px-1">{d}</span></span>
);
const Ddt = ({ x }: { x: string }) => <Frac n={<>d<i>{x}</i></>} d={<>d<i>t</i></>} />;
const sub = (base: string, s: ReactNode) => <><i>{base}</i><sub className="not-italic">{s}</sub></>;

const EQUATIONS: { label: string; rows: ReactNode[] }[] = [
  { label: "Transmission between rounds", rows: [
    <><Ddt x="S" /> = <i>μ</i>(1 − <i>S</i>) + <i>ρD</i> − <i>λS</i></>,
    <><Ddt x="I" /> = <i>λS</i> − (<i>σ</i> + <i>μ</i>)<i>I</i></>,
    <><Ddt x="A" /> = <i>σI</i> − (<i>γ</i> + <i>μ</i>)<i>A</i></>,
    <><Ddt x="D" /> = <i>γA</i> − (<i>ρ</i> + <i>μ</i>)<i>D</i></>,
    <><i>λ</i> = <i>β</i>(<i>I</i> + <i>A</i>),&emsp;<i>S</i> + <i>I</i> + <i>A</i> + <i>D</i> = 1,&emsp;TF = <i>A</i> + <i>D</i></>,
  ] },
  { label: "Treatment round j, at week 52(j − 1), j = 1 … n", rows: [
    <><i>S</i><sup>+</sup> = <i>S</i> + <i>ceI</i>,&emsp;<i>I</i><sup>+</sup> = (1 − <i>ce</i>)<i>I</i>,&emsp;<i>A</i><sup>+</sup> = (1 − <i>ce</i>)<i>A</i>,&emsp;<i>D</i><sup>+</sup> = <i>D</i> + <i>ceA</i></>,
  ] },
  { label: "Facial cleanliness and environment", rows: [
    <><i>m</i>(<i>p</i>, <i>f</i>, <i>w</i>) = [<i>p</i> + <i>θ</i>(1 − <i>p</i>)] × [1 + {sub("φ", "f")}<i>f</i> + {sub("φ", "w")}<i>w</i>]</>,
    <>{sub("β", "F&E")} = <i>β</i> × <Frac n={<><i>m</i>(<i>p</i>*, <i>f</i>*, <i>w</i>*)</>} d={<><i>m</i>(<i>p</i>, <i>f</i>, <i>w</i>)</>} /></>,
  ] },
  { label: "Calibration to the starting TF", rows: [
    <><i>I</i>* = <Frac n={<>{sub("TF", "0")}</>} d={<><i>a</i>(1 + <i>g</i>)</>} />,&emsp;<i>A</i>* = <i>aI</i>*,&emsp;<i>D</i>* = <i>agI</i>*,&emsp;<i>S</i>* = 1 − <i>I</i>* − <i>A</i>* − <i>D</i>*,&emsp;<i>a</i> = <Frac n={<i>σ</i>} d={<><i>γ</i> + <i>μ</i></>} />,&ensp;<i>g</i> = <Frac n={<i>γ</i>} d={<><i>ρ</i> + <i>μ</i></>} /></>,
    <><i>β</i> = <Frac n={<>(<i>σ</i> + <i>μ</i>)<i>I</i>*</>} d={<><i>S</i>*(<i>I</i>* + <i>A</i>*)</>} />,&emsp;{sub("R", "0")} = <Frac n={<><i>β</i>(<i>σ</i> + <i>γ</i> + <i>μ</i>)</>} d={<>(<i>σ</i> + <i>μ</i>)(<i>γ</i> + <i>μ</i>)</>} /> = <Frac n="1" d={<><i>S</i>*</>} /></>,
  ] },
];

/** The system as it is integrated, numbered for citation in a report. */
export function GoverningEquations() {
  let n = 0;
  return (
    <div className="max-w-4xl space-y-3 rounded-md border bg-muted/30 p-3" role="group" aria-label="Governing equations of the transmission model">
      {EQUATIONS.map((g) => (
        <div key={g.label}>
          <p className="text-[11px] font-semibold">{g.label}</p>
          <div className="overflow-x-auto">
            {g.rows.map((row, k) => (
              <div key={k} className="flex min-w-max items-center justify-between gap-6 py-1.5 text-[13px]" style={MATH}>
                <span className="whitespace-nowrap pl-3">{row}</span>
                <span className="not-italic tabular-nums text-muted-foreground">({++n})</span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        <i style={MATH}>S</i>, <i style={MATH}>I</i>, <i style={MATH}>A</i> and <i style={MATH}>D</i> are proportions of children aged 1–9 and <i style={MATH}>t</i> is in weeks. <i style={MATH}>λ</i> is the force of infection and <i style={MATH}>β</i> the transmission coefficient; 1/<i style={MATH}>σ</i>, 1/<i style={MATH}>γ</i> and 1/<i style={MATH}>ρ</i> are the mean durations of incubation ({MODEL.incubationWeeks} weeks), infection ({MODEL.infectionWeeks} weeks) and TF after clearance ({MODEL.residualDiseaseWeeks} weeks). <i style={MATH}>μ</i> = 1/({MODEL.cohortYears} × 52) per week is the rate at which children leave the age group; they are replaced by susceptible children, so the population stays constant. In (6), <i style={MATH}>c</i> is the proportion who swallowed a full dose, <i style={MATH}>e</i> the efficacy of a dose, and the superscript + marks the state immediately after the round: cleared incubating infections return to <i style={MATH}>S</i>, while cleared children with TF keep their signs and move to <i style={MATH}>D</i>. In (7), <i style={MATH}>p</i> is the proportion of children with a clean face, <i style={MATH}>f</i> the proportion with flies on the face (the proportion of households practising open defecation, <i style={MATH}>o</i>, where flies were not observed) and <i style={MATH}>w</i> the proportion of households on unimproved water, with <i style={MATH}>θ</i> = {MODEL.uncleanInfectiousness}, <i style={MATH}>φ</i><sub>f</sub> = {MODEL.flyWeight} and <i style={MATH}>φ</i><sub>w</sub> = {MODEL.waterWeight}; where the face was not observed the first bracket is taken as 1, and an unobserved environmental input contributes nothing to the second. Starred inputs in (8) are the same quantities at the F&E targets, and starred states in (9)–(10) are the endemic equilibrium of (1)–(5) at which TF equals the starting value {`TF`}<sub>0</sub>. Equations (1)–(4) are integrated by a fourth-order Runge–Kutta scheme with a step of {MODEL.dt} weeks.
      </p>
    </div>
  );
}
