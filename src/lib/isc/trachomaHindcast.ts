/**
 * Backward validation (hindcast) of the trachoma models against the recorded
 * TF and TT surveys.
 *
 * TF: for every pair of consecutive surveys in an LGA the transmission model
 * is started at the earlier survey and run to the year of the later one,
 * which it never sees. Two configurations are scored:
 *   previous  β solved at the earlier survey, as the forward projection does
 *   first     β solved at the LGA's first survey and held; the state is reset
 *             to each earlier survey's TF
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
  /** Reliance criteria, fixed before the comparison is read. */
  minTests: 5,
  minAgreement: 0.8,
};

export type Tier = "recorded" | "surveillance" | "unknown";
export type VariantId = "previous" | "first";
export const VARIANT_LABEL: Record<VariantId, string> = {
  previous: "Calibrated to the previous survey",
  first: "Transmission fixed at the first survey",
};

export interface VariantResult {
  beta: number; start: Compartments;
  /** TF (%) at the later survey with a round every year at the most favourable uptake and efficacy. */
  low: number;
  /** TF (%) at the later survey with no treatment in the interval. */
  high: number;
  predicted: number | null; predLow: number | null; predHigh: number | null;
  impliedRounds: number; impliedTf: number;
  consistent: boolean;
  error: number | null;
  thresholdAgree: boolean | null;
}

export interface HindcastInterval {
  id: string; key: string; state: string; lga: string;
  from: TrachomaSurvey; to: TrachomaSurvey; years: number; weeks: number;
  tier: Tier; recorded: number | null; rounds: number | null; maxRounds: number; whoReference: number;
  observed: number; obsLow: number; obsHigh: number;
  variants: Record<VariantId, VariantResult>;
}

export interface Score { n: number; mae: number | null; bias: number | null; rmse: number | null; naiveMae: number | null; skill: number | null; agree: number; consistent: number }
export type Grade = "supported" | "partial" | "not-supported" | "insufficient";

export interface TtCheck { id: string; key: string; state: string; lga: string; year: number; observed: number; predicted: number; previous: number; rule: "trend" | "carried"; priorSurveys: number }

export interface Hindcast {
  intervals: HindcastInterval[];
  lgas: number;
  tiers: Record<Tier, number>;
  point: Record<VariantId, Score>;
  unknown: Record<VariantId, { n: number; consistent: number; outside: HindcastInterval[] }>;
  grade: Record<VariantId, Grade>;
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

const observedRange = (sv: TrachomaSurvey): [number, number] => {
  const tf = sv.tf_prevalence!;
  if (sv.tf_ci_low != null && sv.tf_ci_high != null) return [sv.tf_ci_low, sv.tf_ci_high];
  return [tf * (1 - ENSEMBLE.tfSpreadUnreported), tf * (1 + ENSEMBLE.tfSpreadUnreported)];
};

function runVariant(beta: number, start: Compartments, weeks: number, maxRounds: number, rounds: number | null, observed: number, obs: [number, number]): VariantResult {
  const at = (k: number, uptake: number, efficacy: number) => tfAtWeek(start, beta, roundSchedule(weeks, k), uptake / 100, efficacy, weeks);
  const central = Array.from({ length: maxRounds + 1 }, (_, k) => at(k, HINDCAST.uptake, MODEL.efficacy));
  const high = central[0];
  const low = at(maxRounds, HINDCAST.uptakeRange[1], MODEL.efficacyRange[1]);
  let impliedRounds = 0;
  central.forEach((v, k) => { if (Math.abs(v - observed) < Math.abs(central[impliedRounds] - observed)) impliedRounds = k; });
  let predicted: number | null = null, predLow: number | null = null, predHigh: number | null = null;
  if (rounds != null) {
    predicted = rounds <= maxRounds ? central[rounds] : at(rounds, HINDCAST.uptake, MODEL.efficacy);
    predLow = rounds === 0 ? predicted : at(rounds, HINDCAST.uptakeRange[1], MODEL.efficacyRange[1]);
    predHigh = rounds === 0 ? predicted : at(rounds, HINDCAST.uptakeRange[0], MODEL.efficacyRange[0]);
  }
  const [lo, hi] = predicted == null ? [low, high] : [predLow!, predHigh!];
  return {
    beta, start, low, high, predicted, predLow, predHigh, impliedRounds, impliedTf: central[impliedRounds],
    consistent: obs[1] >= lo && obs[0] <= hi,
    error: predicted == null ? null : predicted - observed,
    thresholdAgree: predicted == null ? null : predicted < TF_THRESHOLD === observed < TF_THRESHOLD,
  };
}

function score(pairs: { predicted: number; observed: number; naive: number; agree: boolean; consistent: boolean }[]): Score {
  const n = pairs.length;
  if (!n) return { n, mae: null, bias: null, rmse: null, naiveMae: null, skill: null, agree: 0, consistent: 0 };
  const mean = (f: (p: (typeof pairs)[number]) => number) => pairs.reduce((s, p) => s + f(p), 0) / n;
  const mae = mean((p) => Math.abs(p.predicted - p.observed));
  const naiveMae = mean((p) => Math.abs(p.naive - p.observed));
  const skill = naiveMae > 1e-9 ? 1 - mae / naiveMae : null;
  return {
    n, mae, naiveMae, bias: mean((p) => p.predicted - p.observed), rmse: Math.sqrt(mean((p) => (p.predicted - p.observed) ** 2)),
    skill: skill != null && Math.abs(skill) < 1e-6 ? 0 : skill,
    agree: pairs.filter((p) => p.agree).length, consistent: pairs.filter((p) => p.consistent).length,
  };
}

export function gradeOf(s: Score): Grade {
  if (s.n < HINDCAST.minTests) return "insufficient";
  const better = (s.skill ?? 0) > 0, sameSide = s.agree / s.n >= HINDCAST.minAgreement;
  return better && sameSide ? "supported" : better || sameSide ? "partial" : "not-supported";
}

const HELD = new WeakMap<LgaFindings[], Hindcast>();

export function runHindcast(lgas: LgaFindings[]): Hindcast {
  const held = HELD.get(lgas);
  if (held) return held;
  const intervals: HindcastInterval[] = [];
  const checks: TtCheck[] = [];
  const withIntervals = new Set<string>();
  for (const l of lgas) {
    const tf = l.surveys.filter((x) => x.tf_prevalence != null).sort((a, b) => a.survey_year - b.survey_year);
    const anchor = tf.length ? calibrate(tf[0].tf_prevalence!) : null;
    for (let j = 1; j < tf.length; j++) {
      const from = tf[j - 1], to = tf[j], years = to.survey_year - from.survey_year;
      if (years <= 0) continue;
      const recorded = to.mda_rounds_since ?? null;
      const tier: Tier = recorded != null ? "recorded" : /surveillance/i.test(to.survey_type) ? "surveillance" : "unknown";
      const rounds = tier === "recorded" ? recorded : tier === "surveillance" ? 0 : null;
      const weeks = years * 52, maxRounds = years, observed = to.tf_prevalence!, obs = observedRange(to);
      const previous = calibrate(from.tf_prevalence!);
      withIntervals.add(l.key);
      intervals.push({
        id: `${l.key}|${from.survey_year}|${to.survey_year}`, key: l.key, state: l.state, lga: l.lga, from, to, years, weeks, tier, recorded, rounds, maxRounds,
        whoReference: Math.max(0, Math.min(whoRounds(from.tf_prevalence!), years)),
        observed, obsLow: obs[0], obsHigh: obs[1],
        variants: {
          previous: runVariant(previous.beta, previous.state, weeks, maxRounds, rounds, observed, obs),
          first: runVariant(anchor!.beta, stateAt(anchor!.state, from.tf_prevalence!), weeks, maxRounds, rounds, observed, obs),
        },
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
  const variants: VariantId[] = ["previous", "first"];
  const per = <T,>(f: (v: VariantId) => T) => Object.fromEntries(variants.map((v) => [v, f(v)])) as Record<VariantId, T>;
  const point = per((v) => score(intervals.filter((x) => x.variants[v].predicted != null).map((x) => ({ predicted: x.variants[v].predicted!, observed: x.observed, naive: x.from.tf_prevalence!, agree: x.variants[v].thresholdAgree!, consistent: x.variants[v].consistent }))));
  const unknownList = intervals.filter((x) => x.tier === "unknown");
  const ttScore = score(checks.map((c) => ({ predicted: c.predicted, observed: c.observed, naive: c.previous, agree: c.predicted < TT_THRESHOLD === c.observed < TT_THRESHOLD, consistent: false })));
  const result: Hindcast = {
    intervals, lgas: withIntervals.size,
    tiers: { recorded: intervals.filter((x) => x.tier === "recorded").length, surveillance: intervals.filter((x) => x.tier === "surveillance").length, unknown: unknownList.length },
    point,
    unknown: per((v) => { const outside = unknownList.filter((x) => !x.variants[v].consistent); return { n: unknownList.length, consistent: unknownList.length - outside.length, outside }; }),
    grade: per((v) => gradeOf(point[v])),
    tt: { checks, score: ttScore, trend: checks.filter((c) => c.rule === "trend").length, carried: checks.filter((c) => c.rule === "carried").length, grade: gradeOf(ttScore) },
  };
  HELD.set(lgas, result);
  return result;
}

export interface Replay { upper: Point[]; lower: Point[]; central: Point[]; centralKind: "predicted" | "implied" }

/** Trajectories across one interval, for drawing: no treatment, a round every year, and the scored or best-reconciling run. */
export function replay(iv: HindcastInterval, variant: VariantId): Replay {
  const v = iv.variants[variant];
  const run = (k: number, uptake: number, efficacy: number) => simulate({ start: v.start, beta: v.beta, weeks: iv.weeks, roundWeeks: roundSchedule(iv.weeks, k), coverage: uptake / 100, efficacy, sampleEvery: 4 });
  return {
    upper: run(0, 0, MODEL.efficacy),
    lower: run(iv.maxRounds, HINDCAST.uptakeRange[1], MODEL.efficacyRange[1]),
    central: run(iv.rounds ?? v.impliedRounds, HINDCAST.uptake, MODEL.efficacy),
    centralKind: iv.rounds != null ? "predicted" : "implied",
  };
}
