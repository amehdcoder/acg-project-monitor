/**
 * Backward validation (hindcast) of the trachoma models against the recorded
 * TF and TT surveys.
 *
 * TF: for every pair of consecutive surveys in an LGA the transmission model
 * is started at the earlier survey and run to the year of the later one,
 * which it never sees. Three configurations are scored:
 *   previous  β solved at the earlier survey, as the forward projection does
 *   first     β solved at the LGA's first survey and held; the state is reset
 *             to each earlier survey's TF
 *   open      where between those two levels transmission settles is not
 *             fitted but drawn evenly, so the interval carries the doubt
 * Scored predictions carry prediction intervals, scores carry confidence
 * intervals from resampling LGAs, and three forecasts that need no model
 * (no change, previous trend, average change elsewhere) are scored alongside.
 * What can be tested depends on what is known about treatment in between:
 *   recorded      actual rounds entered → point prediction
 *   surveillance  later survey is a surveillance survey, which WHO schedules
 *                 at least two years after MDA stops → no-treatment prediction
 *   unknown       rounds not entered → only the range between no rounds and a
 *                 round every year can be compared with the survey
 * Unknown round counts are never filled in. The number of rounds that would
 * best reconcile model and survey is reported as a diagnostic only.
 *
 * TT: rolling origin. Each TT survey after the first is predicted from the
 * earlier ones with the same rule the dashboard uses to project TT.
 */
import { COVERAGE_TARGET, TF_THRESHOLD, TT_THRESHOLD, ttForecastFor, whoRounds, type LgaFindings, type TrachomaSurvey } from "./trachomaAnalysis";
import { MODEL, calibrate, simulate, tfAtWeek, type Compartments, type Point } from "./trachomaTransmissionModel";
import { ENSEMBLE } from "./trachomaSimulationFigure";

export const HINDCAST = {
  /** Uptake applied to past rounds, for which no uptake record exists. */
  uptake: COVERAGE_TARGET,
  uptakeRange: [60, 95] as [number, number],
  /** Runs per scored interval used for prediction intervals. */
  draws: 120,
  /** Resamples of LGAs used for confidence intervals on the scores. */
  resamples: 1000,
  /** Reliance criteria, fixed before the comparison is read. */
  minTests: 5,
  minAgreement: 0.8,
};

export type Tier = "recorded" | "surveillance" | "unknown";
export type VariantId = "previous" | "first" | "open";
export const VARIANTS: VariantId[] = ["previous", "first", "open"];
export const VARIANT_LABEL: Record<VariantId, string> = {
  previous: "Calibrated to the previous survey",
  first: "Transmission fixed at the first survey",
  open: "Return towards the first survey left open",
};
/**
 * Share of the way (on a ratio scale) from the previous survey's TF to the
 * first survey's TF at which transmission is taken to settle. It is never
 * fitted: 0 and 1 are the two fixed configurations, and the open one draws it
 * evenly between them so that the interval carries this uncertainty.
 */
const RETURN: Record<VariantId, number> = { previous: 0, first: 1, open: 0.5 };

export interface Interval95 { q025: number; q10: number; q25: number; q50: number; q75: number; q90: number; q975: number }
interface Setup { beta: number; start: Compartments }

export interface VariantResult {
  central: Setup; upper: Setup; lower: Setup;
  /** TF (%) at the later survey with a round every year at the most favourable uptake and efficacy. */
  low: number;
  /** TF (%) at the later survey with no treatment in the interval. */
  high: number;
  predicted: number | null;
  /** Prediction interval for the survey result, scored intervals only. */
  pi: Interval95 | null;
  impliedRounds: number; impliedTf: number;
  consistent: boolean;
  error: number | null;
  thresholdAgree: boolean | null;
}

export interface HindcastInterval {
  id: string; key: string; state: string; lga: string;
  from: TrachomaSurvey; to: TrachomaSurvey; firstTf: number; years: number; weeks: number;
  tier: Tier; recorded: number | null; rounds: number | null; maxRounds: number; whoReference: number;
  observed: number; obsLow: number; obsHigh: number;
  variants: Record<VariantId, VariantResult>;
}

export interface Range { value: number; low: number; high: number }
export interface Score {
  n: number; mae: number | null; bias: number | null; rmse: number | null; naiveMae: number | null; skill: number | null; agree: number; consistent: number;
  /** 95% confidence interval of the mean absolute error, from resampling LGAs. */
  maeCi: [number, number] | null;
  /** Mean absolute error minus that of the no-change forecast; negative favours this forecast. */
  vsNoChange: Range | null;
  /** Survey results inside the 50%, 80% and 95% prediction intervals; null for forecasts without intervals. */
  cover: { p50: number; p80: number; p95: number; width95: number } | null;
}
export type Grade = "supported" | "partial" | "not-supported" | "insufficient";
export type BaselineId = "nochange" | "trend" | "pooled";
export const BASELINE_LABEL: Record<BaselineId, string> = {
  nochange: "No change since the previous survey",
  trend: "Previous trend continued",
  pooled: "Average change seen in the other LGAs",
};

export interface TtCheck { id: string; key: string; state: string; lga: string; year: number; observed: number; predicted: number; previous: number; rule: "trend" | "carried"; priorSurveys: number }
/** What it would take for the model to reproduce a rise in TF between two surveys. */
export interface RiseRequirement { interval: HindcastInterval; minReturn: number | null; maxRoundsAtFullReturn: number | null }

export interface Hindcast {
  intervals: HindcastInterval[];
  lgas: number;
  tiers: Record<Tier, number>;
  point: Record<VariantId, Score>;
  baselines: Record<BaselineId, Score>;
  /** Scored intervals for which the trend baseline had no earlier pair of surveys and fell back to no change. */
  trendFallbacks: number;
  bestBaseline: BaselineId;
  unknown: Record<VariantId, { n: number; consistent: number; outside: HindcastInterval[] }>;
  grade: Record<VariantId, Grade>;
  rises: RiseRequirement[];
  tt: { checks: TtCheck[]; score: Score; trend: number; carried: number; grade: Grade };
}

/** Weeks at which k rounds fall in an interval, the last one six months before the later survey. */
export function roundSchedule(weeks: number, k: number): number[] {
  if (k <= 0) return [];
  const last = Math.max(0, weeks - MODEL.impactLagWeeks);
  const spacing = k > 1 ? Math.min(52, last / (k - 1)) : 52;
  return [...new Set(Array.from({ length: k }, (_, j) => Math.round(last - j * spacing)))].sort((a, b) => a - b);
}

/** Equilibrium composition rescaled so that A + D equals the surveyed TF. */
function stateAt(composition: Compartments, tfPct: number): Compartments {
  const tf = Math.min(0.9, Math.max(MODEL.tfFloor, tfPct) / 100);
  const f = tf / (composition.a + composition.d);
  const i = composition.i * f, a = composition.a * f, d = composition.d * f;
  return { s: Math.max(0, 1 - i - a - d), i, a, d };
}

/** Transmission settles at a TF between the previous survey (w = 0) and the first (w = 1); the run starts at the previous survey's TF. */
function setupFor(previousTf: number, firstTf: number, w: number): Setup {
  const p = Math.max(MODEL.tfFloor, previousTf), f = Math.max(MODEL.tfFloor, firstTf);
  const cal = calibrate(Math.pow(p, 1 - w) * Math.pow(f, w));
  return { beta: cal.beta, start: stateAt(cal.state, previousTf) };
}

const spreadOf = (sv: TrachomaSurvey): number => (sv.tf_ci_low != null && sv.tf_ci_high != null && sv.tf_prevalence ? (sv.tf_ci_high - sv.tf_ci_low) / (2 * sv.tf_prevalence) : ENSEMBLE.tfSpreadUnreported);
const observedRange = (sv: TrachomaSurvey): [number, number] => {
  const tf = sv.tf_prevalence!;
  if (sv.tf_ci_low != null && sv.tf_ci_high != null) return [sv.tf_ci_low, sv.tf_ci_high];
  return [tf * (1 - ENSEMBLE.tfSpreadUnreported), tf * (1 + ENSEMBLE.tfSpreadUnreported)];
};

function seeded(text: string): () => number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) { h ^= text.charCodeAt(k); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const normal = (rng: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-12, rng()))) * Math.cos(2 * Math.PI * rng());
const quantile = (sorted: number[], q: number) => { const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); };

const run = (s: Setup, weeks: number, k: number, uptake: number, efficacy: number) => tfAtWeek(s.start, s.beta, roundSchedule(weeks, k), uptake / 100, efficacy, weeks);

/**
 * Prediction interval for the later survey: the earlier survey's sampling
 * error, the unrecorded uptake and efficacy of past rounds, the return of
 * transmission (open configuration only) and the later survey's own sampling
 * error are drawn together.
 */
function predictionIntervals(id: string, from: TrachomaSurvey, to: TrachomaSurvey, firstTf: number, weeks: number, rounds: number): Record<VariantId, Interval95> {
  const rng = seeded(id);
  const out: Record<VariantId, number[]> = { previous: [], first: [], open: [] };
  const sdStart = spreadOf(from) / 1.96, sdObs = spreadOf(to) / 1.96;
  for (let d = 0; d < HINDCAST.draws; d++) {
    const startTf = Math.max(MODEL.tfFloor, from.tf_prevalence! * (1 + sdStart * normal(rng)));
    const uptake = HINDCAST.uptakeRange[0] + rng() * (HINDCAST.uptakeRange[1] - HINDCAST.uptakeRange[0]);
    const efficacy = MODEL.efficacyRange[0] + rng() * (MODEL.efficacyRange[1] - MODEL.efficacyRange[0]);
    const w = rng(), noise = Math.max(0, 1 + sdObs * normal(rng));
    for (const v of VARIANTS) out[v].push(run(setupFor(startTf, firstTf, v === "open" ? w : RETURN[v]), weeks, rounds, uptake, efficacy) * noise);
  }
  const q = (list: number[]): Interval95 => { const s = [...list].sort((a, b) => a - b); return { q025: quantile(s, 0.025), q10: quantile(s, 0.1), q25: quantile(s, 0.25), q50: quantile(s, 0.5), q75: quantile(s, 0.75), q90: quantile(s, 0.9), q975: quantile(s, 0.975) }; };
  return { previous: q(out.previous), first: q(out.first), open: q(out.open) };
}

function runVariant(id: VariantId, previousTf: number, firstTf: number, weeks: number, maxRounds: number, rounds: number | null, observed: number, obs: [number, number], pi: Interval95 | null): VariantResult {
  const central = setupFor(previousTf, firstTf, RETURN[id]);
  // The open configuration spans both fixed ones: least transmission at the lower edge, most at the upper.
  const upper = id === "open" ? setupFor(previousTf, firstTf, firstTf >= previousTf ? 1 : 0) : central;
  const lower = id === "open" ? setupFor(previousTf, firstTf, firstTf >= previousTf ? 0 : 1) : central;
  const byRounds = Array.from({ length: maxRounds + 1 }, (_, k) => run(central, weeks, k, HINDCAST.uptake, MODEL.efficacy));
  const high = run(upper, weeks, 0, 0, MODEL.efficacy);
  const low = run(lower, weeks, maxRounds, HINDCAST.uptakeRange[1], MODEL.efficacyRange[1]);
  let impliedRounds = 0;
  byRounds.forEach((v, k) => { if (Math.abs(v - observed) < Math.abs(byRounds[impliedRounds] - observed)) impliedRounds = k; });
  let predicted: number | null = null;
  if (rounds != null) predicted = id === "open" && pi ? pi.q50 : rounds <= maxRounds ? byRounds[rounds] : run(central, weeks, rounds, HINDCAST.uptake, MODEL.efficacy);
  return {
    central, upper, lower, low, high, predicted, pi: rounds == null ? null : pi, impliedRounds, impliedTf: byRounds[impliedRounds],
    consistent: rounds != null && pi ? observed >= pi.q025 && observed <= pi.q975 : obs[1] >= low && obs[0] <= high,
    error: predicted == null ? null : predicted - observed,
    thresholdAgree: predicted == null ? null : predicted < TF_THRESHOLD === observed < TF_THRESHOLD,
  };
}

interface Pair { key: string; predicted: number; observed: number; naive: number; agree: boolean; consistent: boolean; pi?: Interval95 | null }

const maeOf = (pairs: Pair[], f: (p: Pair) => number) => pairs.reduce((s, p) => s + Math.abs(f(p) - p.observed), 0) / pairs.length;

/** Percentile intervals from resampling whole LGAs, so that repeated surveys of one LGA stay together. */
function resample(pairs: Pair[]): { maeCi: [number, number]; vsNoChange: Range } {
  const groups = [...pairs.reduce((m, p) => m.set(p.key, [...(m.get(p.key) ?? []), p]), new Map<string, Pair[]>()).values()];
  const rng = seeded(`resample|${pairs.length}|${groups.length}`);
  const maes: number[] = [], diffs: number[] = [];
  for (let b = 0; b < HINDCAST.resamples; b++) {
    const sample: Pair[] = [];
    for (let g = 0; g < groups.length; g++) sample.push(...groups[Math.floor(rng() * groups.length)]);
    const m = maeOf(sample, (p) => p.predicted);
    maes.push(m); diffs.push(m - maeOf(sample, (p) => p.naive));
  }
  maes.sort((a, b) => a - b); diffs.sort((a, b) => a - b);
  return {
    maeCi: [quantile(maes, 0.025), quantile(maes, 0.975)],
    vsNoChange: { value: maeOf(pairs, (p) => p.predicted) - maeOf(pairs, (p) => p.naive), low: quantile(diffs, 0.025), high: quantile(diffs, 0.975) },
  };
}

function score(pairs: Pair[]): Score {
  const n = pairs.length;
  if (!n) return { n, mae: null, bias: null, rmse: null, naiveMae: null, skill: null, agree: 0, consistent: 0, maeCi: null, vsNoChange: null, cover: null };
  const mean = (f: (p: Pair) => number) => pairs.reduce((s, p) => s + f(p), 0) / n;
  const mae = maeOf(pairs, (p) => p.predicted), naiveMae = maeOf(pairs, (p) => p.naive);
  const skill = naiveMae > 1e-9 ? 1 - mae / naiveMae : null;
  const withPi = pairs.filter((p) => p.pi);
  const inside = (lo: keyof Interval95, hi: keyof Interval95) => withPi.filter((p) => p.observed >= p.pi![lo] && p.observed <= p.pi![hi]).length;
  return {
    n, mae, naiveMae, bias: mean((p) => p.predicted - p.observed), rmse: Math.sqrt(mean((p) => (p.predicted - p.observed) ** 2)),
    skill: skill != null && Math.abs(skill) < 1e-6 ? 0 : skill,
    agree: pairs.filter((p) => p.agree).length, consistent: pairs.filter((p) => p.consistent).length,
    ...resample(pairs),
    cover: withPi.length === n ? { p50: inside("q25", "q75"), p80: inside("q10", "q90"), p95: inside("q025", "q975"), width95: withPi.reduce((s, p) => s + p.pi!.q975 - p.pi!.q025, 0) / n } : null,
  };
}

/**
 * Supported: enough tests, an error whose 95% interval lies below the
 * no-change forecast's, no simple baseline doing better, and the stated share
 * on the correct side of the threshold. One of the last conditions alone
 * reads as partly supported.
 */
export function gradeOf(s: Score, bestBaselineMae: number | null = s.naiveMae): Grade {
  if (s.n < HINDCAST.minTests) return "insufficient";
  const beatsNoChange = s.vsNoChange != null && s.vsNoChange.high < 0;
  const noWorseThanBaselines = s.mae != null && bestBaselineMae != null && s.mae <= bestBaselineMae + 1e-9;
  const sameSide = s.agree / s.n >= HINDCAST.minAgreement;
  return beatsNoChange && noWorseThanBaselines && sameSide ? "supported" : noWorseThanBaselines || sameSide ? "partial" : "not-supported";
}

function riseRequirement(iv: HindcastInterval): RiseRequirement {
  const prev = iv.from.tf_prevalence!, target = iv.obsLow;
  const at = (w: number, k = 0) => run(setupFor(prev, iv.firstTf, w), iv.weeks, k, HINDCAST.uptake, MODEL.efficacy);
  if (iv.firstTf <= prev || at(1) < target) return { interval: iv, minReturn: at(0) >= target ? 0 : null, maxRoundsAtFullReturn: null };
  let lo = 0, hi = 1;
  if (at(0) >= target) hi = 0;
  else for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (at(mid) >= target) hi = mid; else lo = mid; }
  let most = 0;
  for (let k = 1; k <= iv.maxRounds; k++) if (at(1, k) >= target) most = k; else break;
  return { interval: iv, minReturn: hi, maxRoundsAtFullReturn: most };
}

const HELD = new WeakMap<LgaFindings[], Hindcast>();

export function runHindcast(lgas: LgaFindings[]): Hindcast {
  const held = HELD.get(lgas);
  if (held) return held;
  const intervals: HindcastInterval[] = [];
  const trendOf = new Map<string, number | null>();
  const checks: TtCheck[] = [];
  const withIntervals = new Set<string>();
  for (const l of lgas) {
    const tf = l.surveys.filter((x) => x.tf_prevalence != null).sort((a, b) => a.survey_year - b.survey_year);
    for (let j = 1; j < tf.length; j++) {
      const from = tf[j - 1], to = tf[j], years = to.survey_year - from.survey_year;
      if (years <= 0) continue;
      const recorded = to.mda_rounds_since ?? null;
      const tier: Tier = recorded != null ? "recorded" : /surveillance/i.test(to.survey_type) ? "surveillance" : "unknown";
      const rounds = tier === "recorded" ? recorded : tier === "surveillance" ? 0 : null;
      const weeks = years * 52, maxRounds = years, observed = to.tf_prevalence!, obs = observedRange(to), firstTf = tf[0].tf_prevalence!;
      const id = `${l.key}|${from.survey_year}|${to.survey_year}`;
      const pi = rounds == null ? null : predictionIntervals(id, from, to, firstTf, weeks, rounds);
      const before = tf[j - 2];
      trendOf.set(id, before && before.tf_prevalence! > 0 && from.tf_prevalence! > 0 && from.survey_year > before.survey_year
        ? Math.min(100, from.tf_prevalence! * Math.pow(from.tf_prevalence! / before.tf_prevalence!, years / (from.survey_year - before.survey_year))) : null);
      withIntervals.add(l.key);
      intervals.push({
        id, key: l.key, state: l.state, lga: l.lga, from, to, firstTf, years, weeks, tier, recorded, rounds, maxRounds,
        whoReference: Math.max(0, Math.min(whoRounds(from.tf_prevalence!), years)),
        observed, obsLow: obs[0], obsHigh: obs[1],
        variants: Object.fromEntries(VARIANTS.map((v) => [v, runVariant(v, from.tf_prevalence!, firstTf, weeks, maxRounds, rounds, observed, obs, pi ? pi[v] : null)])) as Record<VariantId, VariantResult>,
      });
    }
    const tt = l.surveys.filter((x) => x.tt_prevalence != null).sort((a, b) => a.survey_year - b.survey_year);
    for (let j = 1; j < tt.length; j++) {
      if (tt[j].survey_year <= tt[j - 1].survey_year) continue;
      const f = ttForecastFor(tt.slice(0, j), tt[j].survey_year);
      if (!f) continue;
      checks.push({ id: `${l.key}|tt|${tt[j].survey_year}`, key: l.key, state: l.state, lga: l.lga, year: tt[j].survey_year, observed: tt[j].tt_prevalence!, predicted: f.value, previous: tt[j - 1].tt_prevalence!, rule: f.basis.startsWith("Log-linear") ? "trend" : "carried", priorSurveys: j });
    }
  }
  const per = <T,>(f: (v: VariantId) => T) => Object.fromEntries(VARIANTS.map((v) => [v, f(v)])) as Record<VariantId, T>;
  const scored = intervals.filter((x) => x.rounds != null);
  const point = per((v) => score(scored.map((x) => ({ key: x.key, predicted: x.variants[v].predicted!, observed: x.observed, naive: x.from.tf_prevalence!, agree: x.variants[v].thresholdAgree!, consistent: x.variants[v].consistent, pi: x.variants[v].pi }))));

  // Simple forecasts that need no transmission model, scored on the same survey results.
  const annualChange = (x: HindcastInterval) => Math.log(Math.max(0.01, x.observed) / Math.max(0.01, x.from.tf_prevalence!)) / x.years;
  const baseline = (f: (x: HindcastInterval) => number) => score(scored.map((x) => { const predicted = f(x); return { key: x.key, predicted, observed: x.observed, naive: x.from.tf_prevalence!, agree: predicted < TF_THRESHOLD === x.observed < TF_THRESHOLD, consistent: false }; }));
  const baselines: Record<BaselineId, Score> = {
    nochange: baseline((x) => x.from.tf_prevalence!),
    trend: baseline((x) => trendOf.get(x.id) ?? x.from.tf_prevalence!),
    pooled: baseline((x) => {
      const others = scored.filter((o) => o.key !== x.key);
      if (!others.length) return x.from.tf_prevalence!;
      return Math.min(100, x.from.tf_prevalence! * Math.exp((others.reduce((s, o) => s + annualChange(o), 0) / others.length) * x.years));
    }),
  };
  const bestBaseline = (Object.keys(baselines) as BaselineId[]).reduce((b, k) => ((baselines[k].mae ?? Infinity) < (baselines[b].mae ?? Infinity) ? k : b), "nochange" as BaselineId);

  const unknownList = intervals.filter((x) => x.tier === "unknown");
  const ttScore = score(checks.map((c) => ({ key: c.key, predicted: c.predicted, observed: c.observed, naive: c.previous, agree: c.predicted < TT_THRESHOLD === c.observed < TT_THRESHOLD, consistent: false })));
  const result: Hindcast = {
    intervals, lgas: withIntervals.size,
    tiers: { recorded: intervals.filter((x) => x.tier === "recorded").length, surveillance: intervals.filter((x) => x.tier === "surveillance").length, unknown: unknownList.length },
    point, baselines, bestBaseline,
    trendFallbacks: scored.filter((x) => trendOf.get(x.id) == null).length,
    unknown: per((v) => { const outside = unknownList.filter((x) => !x.variants[v].consistent); return { n: unknownList.length, consistent: unknownList.length - outside.length, outside }; }),
    grade: per((v) => gradeOf(point[v], baselines[bestBaseline].mae)),
    rises: intervals.filter((x) => x.obsLow > x.from.tf_prevalence!).map(riseRequirement),
    tt: { checks, score: ttScore, trend: checks.filter((c) => c.rule === "trend").length, carried: checks.filter((c) => c.rule === "carried").length, grade: gradeOf(ttScore) },
  };
  HELD.set(lgas, result);
  return result;
}

export interface Replay { upper: Point[]; lower: Point[]; central: Point[]; centralKind: "predicted" | "implied" }

/** Trajectories across one interval, for drawing: no treatment, a round every year, and the scored or best-reconciling run. */
export function replay(iv: HindcastInterval, variant: VariantId): Replay {
  const v = iv.variants[variant];
  const path = (s: Setup, k: number, uptake: number, efficacy: number) => simulate({ start: s.start, beta: s.beta, weeks: iv.weeks, roundWeeks: roundSchedule(iv.weeks, k), coverage: uptake / 100, efficacy, sampleEvery: 4 });
  return {
    upper: path(v.upper, 0, 0, MODEL.efficacy),
    lower: path(v.lower, iv.maxRounds, HINDCAST.uptakeRange[1], MODEL.efficacyRange[1]),
    central: path(v.central, iv.rounds ?? v.impliedRounds, HINDCAST.uptake, MODEL.efficacy),
    centralKind: iv.rounds != null ? "predicted" : "implied",
  };
}
