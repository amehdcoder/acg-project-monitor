/**
 * Data behind the simulation figure in the Trachoma transmission model:
 * an uncertainty ensemble around the scheduled-rounds scenario and a response
 * surface of TF at the impact survey over uptake and transmission reduction.
 *
 * Draws are seeded from the LGA key, so the same inputs always give the same
 * figure. Nothing here is stored.
 */
import { TF_THRESHOLD, type LgaFindings } from "./trachomaAnalysis";
import { MODEL, calibrate, simulate, tfAtWeek, type TransmissionResult } from "./trachomaTransmissionModel";

export const ENSEMBLE = {
  draws: 160,
  /** Relative spread given to a surveyed TF that was recorded without a confidence interval. */
  tfSpreadUnreported: 0.15,
  /** Relative spread given to the reference TF used when there is neither survey nor child observations. */
  tfSpreadReference: 0.25,
};

const range = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, k) => from + k * by);
export const SURFACE = { uptake: range(40, 100, 5), reduction: range(0, 50, 5) };

export interface SimulationFigure {
  result: TransmissionResult;
  draws: number;
  weeks: number[];
  median: number[];
  bands: { level: 95 | 80 | 50; low: number[]; high: number[] }[];
  /** Share of runs (%) with TF below 5%, at each sampled week. */
  pBelow: number[];
  impact: { median: number; low: number; high: number; pBelow: number };
  tfRange: { low: number; high: number; basis: string };
  surface: { uptake: number[]; reduction: number[]; tf: number[][]; max: number };
  markers: { current: { uptake: number; reduction: number }; target: { uptake: number; reduction: number } | null };
}

function seedOf(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) { h ^= text.charCodeAt(k); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function generator(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (u: () => number) => Math.sqrt(-2 * Math.log(Math.max(u(), 1e-12))) * Math.cos(2 * Math.PI * u());
function triangular(u: number, low: number, mode: number, high: number): number {
  if (high - low < 1e-9) return mode;
  const c = (mode - low) / (high - low);
  return u < c ? low + Math.sqrt(u * (high - low) * (mode - low)) : high - Math.sqrt((1 - u) * (high - low) * (high - mode));
}
const quantile = (sorted: Float64Array, q: number) => {
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
};

/** Plausible range of the starting TF, and what it rests on. */
export function startingTfRange(l: LgaFindings, r: TransmissionResult): SimulationFigure["tfRange"] {
  const tf = r.inputs.tf;
  let low: number, high: number, basis: string;
  if (r.inputs.tfBasis === "measured") {
    const lo = l.lastTf?.tf_ci_low, hi = l.lastTf?.tf_ci_high;
    if (lo != null && hi != null) { low = lo; high = hi; basis = "the survey's 95% confidence interval"; }
    else { low = tf * (1 - ENSEMBLE.tfSpreadUnreported); high = tf * (1 + ENSEMBLE.tfSpreadUnreported); basis = `±${ENSEMBLE.tfSpreadUnreported * 100}% of the surveyed value, as no confidence interval was recorded`; }
  } else if (l.indicativeTf) { low = l.indicativeTf.low; high = l.indicativeTf.high; basis = "the range of the modelled estimate"; }
  else { low = tf * (1 - ENSEMBLE.tfSpreadReference); high = tf * (1 + ENSEMBLE.tfSpreadReference); basis = `±${ENSEMBLE.tfSpreadReference * 100}% of the reference value`; }
  return { low: Math.max(0, Math.min(low, tf)), high: Math.max(high, tf), basis };
}

const FIGURES = new WeakMap<TransmissionResult, SimulationFigure>();

export function buildSimulationFigure(l: LgaFindings, r: TransmissionResult, draws = ENSEMBLE.draws): SimulationFigure {
  const held = FIGURES.get(r);
  if (held && held.draws === draws) return held;

  const u = generator(seedOf(r.key));
  const tfRange = startingTfRange(l, r);
  const sd = Math.max(0, r.inputs.coverageHigh - r.inputs.coverageLow) / 3.92;
  const [effLow, effHigh] = MODEL.efficacyRange;

  let weeks: number[] = [];
  const runs: Float64Array[] = [];
  for (let k = 0; k < draws; k++) {
    const tf = triangular(u(), tfRange.low, r.inputs.tf, tfRange.high);
    const coverage = Math.min(100, Math.max(0, r.inputs.coverage + sd * normal(u))) / 100;
    const efficacy = effLow + (effHigh - effLow) * u();
    const c = calibrate(tf);
    const points = simulate({ start: c.state, beta: c.beta * r.history.lift, weeks: r.horizonWeeks, roundWeeks: r.roundWeeks, coverage, efficacy });
    if (!k) weeks = points.map((p) => p.week);
    runs.push(Float64Array.from(points, (p) => p.tf));
  }

  const n = weeks.length;
  const median = new Array<number>(n), pBelow = new Array<number>(n);
  const bands: SimulationFigure["bands"] = [95, 80, 50].map((level) => ({ level: level as 95 | 80 | 50, low: new Array<number>(n), high: new Array<number>(n) }));
  const column = new Float64Array(draws);
  for (let j = 0; j < n; j++) {
    let below = 0;
    for (let k = 0; k < draws; k++) { column[k] = runs[k]![j]!; if (column[k]! < TF_THRESHOLD) below++; }
    column.sort();
    median[j] = quantile(column, 0.5);
    pBelow[j] = (below / draws) * 100;
    for (const b of bands) { const tail = (1 - b.level / 100) / 2; b.low[j] = quantile(column, tail); b.high[j] = quantile(column, 1 - tail); }
  }
  const at = weeks.indexOf(r.impactWeek) >= 0 ? weeks.indexOf(r.impactWeek) : n - 1;
  const impact = { median: median[at]!, low: bands[0]!.low[at]!, high: bands[0]!.high[at]!, pBelow: pBelow[at]! };

  const { state, beta } = r.calibration;
  const tf = SURFACE.reduction.map((cut) => SURFACE.uptake.map((cov) => tfAtWeek(state, beta * (1 - cut / 100), r.roundWeeks, cov / 100, MODEL.efficacy, r.impactWeek)));
  const surface = { ...SURFACE, tf, max: Math.max(...tf.flat()) };

  const targetCut = (1 - r.betaRatioTarget) * 100;
  const markers = {
    current: { uptake: r.inputs.coverage, reduction: 0 },
    target: r.inputs.hasHygieneData && (targetCut > 0.5 || r.scenarios[2]!.coverage > r.inputs.coverage + 0.5) ? { uptake: r.scenarios[2]!.coverage, reduction: targetCut } : null,
  };

  const figure: SimulationFigure = { result: r, draws, weeks, median, bands, pBelow, impact, tfRange, surface, markers };
  FIGURES.set(r, figure);
  return figure;
}
