/**
 * Compartmental transmission model for ocular Chlamydia trachomatis in
 * children aged 1–9 years, parameterised per LGA from the supervision
 * checklist (facial cleanliness, WASH, azithromycin uptake) and the recorded
 * TF surveys.
 *
 * Structure: the four states S, I, ID, D of Pinsent & Hollingsworth (PLoS Negl
 * Trop Dis 2018;12(10):e0006531), selected in Pinsent & Gambhir (PLoS Negl
 * Trop Dis 2017;11(2):e0005378), written here as S, I, A, D. It corresponds
 * to their Model 1 (no reinfection from D) without age structure or the
 * 'ladder of infection' of Gambhir et al. (PLoS Negl Trop Dis 2009;3(6):e462).
 * Durations: Grassly et al. (PLoS Negl Trop Dis 2008;2(12):e341). Efficacy:
 * Liu et al. (Epidemics 2014;6:10–17), as used by Pinsent & Hollingsworth.
 *
 *   S  susceptible
 *   I  infected, no clinical signs yet (incubating)
 *   A  infected with active disease (TF)
 *   D  active disease persisting after the infection has cleared
 *
 *   dS/dt = μ(1 − S) + ρD − λS
 *   dI/dt = λS − (σ + μ)I
 *   dA/dt = σI − (γ + μ)A
 *   dD/dt = γA − (ρ + μ)D            λ = β(I + A)
 *
 * TF prevalence is A + D; infection prevalence is I + A. Time is in weeks and
 * the population is closed and normalised to 1; μ replaces children who age
 * out of the 1–9 group with susceptibles.
 *
 * The natural-history constants below are fixed literature assumptions, not
 * estimates from the checklist. Everything else is derived from the data.
 */
import { COVERAGE_TARGET, TF_PRIOR, TF_THRESHOLD, UNCLEAN_FACE_OR, whoRounds, type LgaFindings, type TrachomaSurvey } from "./trachomaAnalysis";

export const MODEL = {
  incubationWeeks: 2,
  infectionWeeks: 17,
  /** Post-infection inflammation: 5 weeks (95% CI 3.6–8.0), Grassly et al. 2008. */
  residualDiseaseWeeks: 5,
  cohortYears: 9,
  /** Probability that a swallowed full dose of azithromycin clears infection. */
  efficacy: 0.85,
  efficacyRange: [0.75, 0.95] as [number, number],
  /** Relative infectiousness of a child with ocular or nasal discharge. */
  uncleanInfectiousness: UNCLEAN_FACE_OR,
  /** Added transmission at 100% of children with flies on the face. */
  flyWeight: 0.35,
  /** Added transmission at 100% of households on unimproved water. */
  waterWeight: 0.15,
  /** Integration step (weeks). */
  dt: 0.25,
  /** Impact surveys are held at least six months after the final round. */
  impactLagWeeks: 26,
  /** TF floor used so that an LGA measured at 0% can still be simulated. */
  tfFloor: 0.1,
};

export const FE_TARGETS = { cleanFace: 80, flies: 10, openDefecation: 10, unimprovedWater: 20 };

const R = {
  sigma: 1 / MODEL.incubationWeeks,
  gamma: 1 / MODEL.infectionWeeks,
  rho: 1 / MODEL.residualDiseaseWeeks,
  mu: 1 / (MODEL.cohortYears * 52),
};

export interface Compartments { s: number; i: number; a: number; d: number }
export const tfOf = (c: Compartments) => (c.a + c.d) * 100;
export const infectionOf = (c: Compartments) => (c.i + c.a) * 100;

export interface Calibration { beta: number; r0: number; state: Compartments; setPointTf: number }

/**
 * Solve the endemic equilibrium that reproduces a given TF prevalence (%).
 * Returns the transmission coefficient β, the implied R0 (= 1 / S*) and the
 * compartment occupancy at that equilibrium.
 */
export function calibrate(tfPct: number): Calibration {
  const tf = Math.min(0.9, Math.max(MODEL.tfFloor, tfPct) / 100);
  const s1 = R.sigma + R.mu, g1 = R.gamma + R.mu, r1 = R.rho + R.mu;
  const aPerI = R.sigma / g1;
  const dPerI = aPerI * (R.gamma / r1);
  const i = tf / (aPerI + dPerI);
  const a = aPerI * i, d = dPerI * i, s = 1 - i - a - d;
  const lambda = (s1 * i) / s;
  return { beta: lambda / (i + a), r0: 1 / s, state: { s, i, a, d }, setPointTf: tf * 100 };
}

const infectiousWeeks = 1 / (R.sigma + R.mu) + R.sigma / ((R.sigma + R.mu) * (R.gamma + R.mu));
/** Basic reproduction number implied by a transmission coefficient. */
export const r0Of = (beta: number) => beta * infectiousWeeks;
/** TF (%) at which a transmission coefficient settles when nothing else changes; 0 when R0 ≤ 1. */
export function equilibriumTf(beta: number): number {
  const r0 = r0Of(beta);
  if (r0 <= 1) return 0;
  const aPerI = R.sigma / (R.gamma + R.mu), dPerI = aPerI * (R.gamma / (R.rho + R.mu));
  return ((1 - 1 / r0) / (1 + aPerI + dPerI)) * (aPerI + dPerI) * 100;
}

function derivs(c: Compartments, beta: number): Compartments {
  const lambda = beta * (c.i + c.a);
  return {
    s: R.mu * (1 - c.s) + R.rho * c.d - lambda * c.s,
    i: lambda * c.s - (R.sigma + R.mu) * c.i,
    a: R.sigma * c.i - (R.gamma + R.mu) * c.a,
    d: R.gamma * c.a - (R.rho + R.mu) * c.d,
  };
}
const add = (c: Compartments, k: Compartments, h: number): Compartments => ({ s: c.s + k.s * h, i: c.i + k.i * h, a: c.a + k.a * h, d: c.d + k.d * h });

/** One fourth-order Runge–Kutta step of length dt weeks. */
export function step(c: Compartments, beta: number, dt = MODEL.dt): Compartments {
  const k1 = derivs(c, beta), k2 = derivs(add(c, k1, dt / 2), beta), k3 = derivs(add(c, k2, dt / 2), beta), k4 = derivs(add(c, k3, dt), beta);
  return {
    s: c.s + (dt / 6) * (k1.s + 2 * k2.s + 2 * k3.s + k4.s),
    i: c.i + (dt / 6) * (k1.i + 2 * k2.i + 2 * k3.i + k4.i),
    a: c.a + (dt / 6) * (k1.a + 2 * k2.a + 2 * k3.a + k4.a),
    d: c.d + (dt / 6) * (k1.d + 2 * k2.d + 2 * k3.d + k4.d),
  };
}

/** A treatment round: a fraction coverage × efficacy of infections is cleared at once. */
export function treat(c: Compartments, coverage: number, efficacy: number): Compartments {
  const p = Math.min(1, Math.max(0, coverage)) * efficacy;
  return { s: c.s + p * c.i, i: c.i * (1 - p), a: c.a * (1 - p), d: c.d + p * c.a };
}

export interface Point { week: number; tf: number; infection: number; s: number; i: number; a: number; d: number }

export interface SimulationSpec { start: Compartments; beta: number; weeks: number; roundWeeks: number[]; coverage: number; efficacy: number; sampleEvery?: number | undefined }

export function simulate(spec: SimulationSpec): Point[] {
  const every = spec.sampleEvery ?? 2;
  const stepsPerWeek = Math.round(1 / MODEL.dt);
  const rounds = new Set(spec.roundWeeks);
  let c = spec.start;
  const out: Point[] = [];
  const push = (week: number) => out.push({ week, tf: tfOf(c), infection: infectionOf(c), s: c.s, i: c.i, a: c.a, d: c.d });
  for (let w = 0; w <= spec.weeks; w++) {
    // The state immediately before a round is recorded, then the round is applied.
    if (w % every === 0 || rounds.has(w)) push(w);
    if (rounds.has(w)) { c = treat(c, spec.coverage, spec.efficacy); push(w); }
    if (w === spec.weeks) break;
    for (let k = 0; k < stepsPerWeek; k++) c = step(c, spec.beta);
  }
  return out;
}

export interface Conditions { cleanFace: number | null; flies: number | null; openDefecation: number | null; unimprovedWater: number | null }

/**
 * Relative transmission implied by observed hygiene and environment.
 * Face: children with discharge are taken to be 2.3 times as infectious.
 * Environment: flies on faces (open defecation as proxy when flies were not
 * observed) and unimproved water raise contact between eyes and secretions.
 */
export function transmissionModifier(c: Conditions): { face: number; environment: number; total: number } {
  const frac = (v: number | null) => (v == null ? null : Math.min(1, Math.max(0, v / 100)));
  const clean = frac(c.cleanFace);
  const face = clean == null ? 1 : (1 - clean) * MODEL.uncleanInfectiousness + clean;
  const fly = frac(c.flies) ?? frac(c.openDefecation) ?? 0;
  const environment = 1 + MODEL.flyWeight * fly + MODEL.waterWeight * (frac(c.unimprovedWater) ?? 0);
  return { face, environment, total: face * environment };
}

export function targetConditions(c: Conditions): Conditions {
  const cap = (v: number | null, t: number) => (v == null ? null : Math.min(v, t));
  return {
    cleanFace: c.cleanFace == null ? null : Math.max(c.cleanFace, FE_TARGETS.cleanFace),
    flies: cap(c.flies, FE_TARGETS.flies),
    openDefecation: cap(c.openDefecation, FE_TARGETS.openDefecation),
    unimprovedWater: cap(c.unimprovedWater, FE_TARGETS.unimprovedWater),
  };
}

/**
 * TF (%) at a given week without retaining the trajectory. A round due in the
 * week being read is not yet applied, matching the scenario tables.
 */
export function tfAtWeek(start: Compartments, beta: number, roundWeeks: number[], coverage: number, efficacy: number, week: number): number {
  const stepsPerWeek = Math.round(1 / MODEL.dt);
  const rounds = new Set(roundWeeks);
  let c = start;
  for (let w = 0; w < week; w++) {
    if (rounds.has(w)) c = treat(c, coverage, efficacy);
    for (let k = 0; k < stepsPerWeek; k++) c = step(c, beta);
  }
  return tfOf(c);
}

/** Weeks at which k rounds fall in an interval, the last one six months before the later survey. */
export function roundSchedule(weeks: number, k: number): number[] {
  if (k <= 0) return [];
  const last = Math.max(0, weeks - MODEL.impactLagWeeks);
  const spacing = k > 1 ? Math.min(52, last / (k - 1)) : 52;
  return [...new Set(Array.from({ length: k }, (_, j) => Math.round(last - j * spacing)))].sort((a, b) => a - b);
}

/** Composition of a state rescaled so that A + D equals a given TF (%). */
export function stateAt(composition: Compartments, tfPct: number): Compartments {
  const tf = Math.min(0.9, Math.max(MODEL.tfFloor, tfPct) / 100);
  const f = tf / (composition.a + composition.d);
  const i = composition.i * f, a = composition.a * f, d = composition.d * f;
  return { s: Math.max(0, 1 - i - a - d), i, a, d };
}

/**
 * Calibration to the recorded survey history.
 *
 * Between each pair of consecutive TF surveys of an LGA one transmission
 * coefficient is solved so that the model, started at the earlier survey,
 * arrives at the later one. Treatment in the interval is applied only where
 * it is known: the recorded number of rounds, or none before a surveillance
 * survey. Where the number of rounds is unknown none is applied, and the
 * coefficient is then transmission net of whatever treatment took place — a
 * lower bound on the underlying level. Nothing here is specific to an LGA:
 * any LGA with two or more TF surveys is fitted from its own record.
 */
export const HISTORY = {
  /** Uptake applied to recorded past rounds, for which no uptake record exists. */
  uptake: COVERAGE_TARGET,
  /** A survey counts as reproduced when the model is within this many percentage points. */
  tolerance: 0.05,
  /** Upper bound on the fitted R0. */
  maxR0: 15,
};
export type HistoryTreatment = "recorded" | "surveillance" | "unknown";
export interface FittedInterval {
  from: TrachomaSurvey; to: TrachomaSurvey; years: number; weeks: number;
  treatment: HistoryTreatment; rounds: number; roundWeeks: number[];
  beta: number; r0: number;
  /** TF (%) this transmission level would settle at with no treatment. */
  sustainedTf: number;
  start: Compartments;
  observed: number; modelTf: number; difference: number; reproduced: boolean;
  /** Set when the survey lies outside what the model can reach in the interval. */
  bound: "floor" | "ceiling" | null;
}
export interface ConstantFit { beta: number; r0: number; sustainedTf: number; modelTf: number[]; rmse: number }
export interface HistoryFit {
  /** TF surveys used, one per year, oldest first. */
  surveys: TrachomaSurvey[];
  intervals: FittedInterval[];
  reproduced: number;
  maxAbsDifference: number;
  /** One transmission level held over the whole record, for comparison (three or more surveys). */
  constant: ConstantFit | null;
}

const FITS = new Map<string, HistoryFit>();
const MAX_HELD_FITS = 400;

export function tfHistory(surveys: TrachomaSurvey[]): TrachomaSurvey[] {
  const byYear = new Map<number, TrachomaSurvey>();
  for (const sv of surveys) if (sv.tf_prevalence != null && Number.isFinite(sv.tf_prevalence) && Number.isFinite(sv.survey_year)) byYear.set(sv.survey_year, sv);
  return [...byYear.values()].sort((a, b) => a.survey_year - b.survey_year);
}

/** Fit the model to an LGA's recorded TF surveys. Held by the content of the record, so an unchanged history is never refitted. */
export function fitHistory(surveys: TrachomaSurvey[]): HistoryFit {
  const tf = tfHistory(surveys);
  const signature = tf.map((x) => `${x.survey_year}:${x.tf_prevalence}:${x.tf_ci_low ?? ""}:${x.tf_ci_high ?? ""}:${x.mda_rounds_since ?? "?"}:${x.survey_type}`).join("|");
  const held = FITS.get(signature);
  if (held) return held;

  const betaMax = HISTORY.maxR0 / infectiousWeeks;
  const plan = tf.slice(1).map((to, j) => {
    const from = tf[j]!, years = to.survey_year - from.survey_year, weeks = years * 52;
    const recorded = to.mda_rounds_since ?? null;
    const treatment: HistoryTreatment = recorded != null ? "recorded" : /surveillance/i.test(to.survey_type) ? "surveillance" : "unknown";
    const rounds = treatment === "recorded" ? Math.max(0, Math.round(recorded!)) : 0;
    return { from, to, years, weeks, treatment, rounds, roundWeeks: roundSchedule(weeks, rounds) };
  });
  const advance = (start: Compartments, beta: number, p: (typeof plan)[number]) => {
    const stepsPerWeek = Math.round(1 / MODEL.dt), due = new Set(p.roundWeeks);
    let c = start;
    for (let w = 0; w < p.weeks; w++) {
      if (due.has(w)) c = treat(c, HISTORY.uptake / 100, MODEL.efficacy);
      for (let k = 0; k < stepsPerWeek; k++) c = step(c, beta);
    }
    return c;
  };
  const firstState = tf.length ? stateAt(calibrate(tf[0]!.tf_prevalence!).state, tf[0]!.tf_prevalence!) : null;

  const intervals: FittedInterval[] = [];
  let start = firstState;
  for (const p of plan) {
    const observed = p.to.tf_prevalence!, target = Math.max(MODEL.tfFloor, observed);
    let beta: number, end: Compartments, bound: FittedInterval["bound"] = null;
    const atZero = advance(start!, 0, p);
    if (tfOf(atZero) >= target) { beta = 0; end = atZero; if (tfOf(atZero) - target > HISTORY.tolerance) bound = "floor"; }
    else {
      const atMax = advance(start!, betaMax, p);
      if (tfOf(atMax) <= target) { beta = betaMax; end = atMax; if (target - tfOf(atMax) > HISTORY.tolerance) bound = "ceiling"; }
      else {
        let lo = 0, hi = betaMax;
        end = atMax;
        for (let k = 0; k < 34; k++) { const mid = (lo + hi) / 2; end = advance(start!, mid, p); if (tfOf(end) < target) lo = mid; else hi = mid; if (Math.abs(tfOf(end) - target) < 1e-4) { lo = hi = mid; break; } }
        beta = (lo + hi) / 2;
      }
    }
    const modelTf = tfOf(end), difference = modelTf - observed;
    intervals.push({ ...p, beta, r0: r0Of(beta), sustainedTf: equilibriumTf(beta), start: start!, observed, modelTf, difference, reproduced: Math.abs(modelTf - target) <= HISTORY.tolerance, bound });
    // The next interval starts from the model's own state, rescaled only if the survey was not reached.
    start = end.a + end.d > 1e-9 ? stateAt(end, observed) : stateAt(calibrate(observed).state, observed);
  }

  let constant: ConstantFit | null = null;
  if (tf.length >= 3 && firstState) {
    const trace = (beta: number) => { let c = firstState; return plan.map((p) => { c = advance(c, beta, p); return tfOf(c); }); };
    const loss = (beta: number) => trace(beta).reduce((s, v, k) => s + Math.log((v + 0.1) / (plan[k]!.to.tf_prevalence! + 0.1)) ** 2, 0);
    const grid = Array.from({ length: 25 }, (_, k) => (betaMax / 3) * (k / 24) ** 2);
    let best = 0;
    const costs = grid.map(loss);
    costs.forEach((c, k) => { if (c < costs[best]!) best = k; });
    let lo = grid[Math.max(0, best - 1)], hi = grid[Math.min(grid.length - 1, best + 1)];
    const g = (Math.sqrt(5) - 1) / 2;
    let x1 = hi! - g * (hi! - lo!), x2 = lo! + g * (hi! - lo!), f1 = loss(x1), f2 = loss(x2);
    for (let k = 0; k < 22; k++) {
      if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo!); f1 = loss(x1); }
      else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi! - lo); f2 = loss(x2); }
    }
    const beta = (lo! + hi!) / 2, modelTf = trace(beta);
    constant = { beta, r0: r0Of(beta), sustainedTf: equilibriumTf(beta), modelTf, rmse: Math.sqrt(modelTf.reduce((s, v, k) => s + (v - plan[k]!.to.tf_prevalence!) ** 2, 0) / modelTf.length) };
  }

  const fit: HistoryFit = { surveys: tf, intervals, reproduced: intervals.filter((x) => x.reproduced).length, maxAbsDifference: intervals.reduce((m, x) => Math.max(m, Math.abs(x.difference)), 0), constant };
  if (FITS.size >= MAX_HELD_FITS) FITS.delete(FITS.keys().next().value as string);
  FITS.set(signature, fit);
  return fit;
}

export type ScenarioId = "none" | "observed" | "target";
export interface Scenario {
  id: ScenarioId; label: string; coverage: number; betaRatio: number; points: Point[];
  tfAt: { months: number; tf: number }[];
  tfAtImpact: number;
  weeksBelowThreshold: number | null;
  reboundWeek: number | null;
  tfEnd: number;
}

export interface TransmissionInputs {
  tf: number; tfBasis: "measured" | "modelled" | "prior"; tfYear: number | null;
  coverage: number; coverageBasis: "observed" | "target"; coverageLow: number; coverageHigh: number;
  conditions: Conditions; hasHygieneData: boolean;
  households: number; childrenObserved: number;
}

export interface TransmissionResult {
  key: string; state: string; lga: string;
  inputs: TransmissionInputs;
  calibration: Calibration;
  /**
   * How the recorded surveys set the transmission level carried into the
   * projection. `carried` is true when the level fitted to the latest interval
   * exceeds the one that merely sustains the latest TF, and is used instead.
   */
  history: { fit: HistoryFit | null; carried: boolean; equilibriumBeta: number; lift: number };
  modifier: { face: number; environment: number; total: number };
  betaRatioTarget: number;
  rounds: number; roundWeeks: number[]; impactWeek: number; horizonWeeks: number;
  scenarios: Scenario[];
  band: { week: number; low: number; high: number }[];
  /** Lowest coverage (%) at which TF is below 5% at the impact survey; null when not attainable. */
  requiredCoverage: number | null;
}

const at = (points: Point[], week: number) => {
  // Value just before any round applied in that week.
  const p = points.find((x) => x.week === week) ?? points.reduce((b, x) => (Math.abs(x.week - week) < Math.abs(b.week - week) ? x : b));
  return p.tf;
};

function summarise(id: ScenarioId, label: string, coverage: number, betaRatio: number, points: Point[], impactWeek: number, lastRound: number | null): Scenario {
  const below = points.find((p) => p.tf < TF_THRESHOLD);
  const rebound = lastRound == null ? null : points.find((p, k) => p.week > lastRound && p.tf >= TF_THRESHOLD && k > 0 && points[k - 1]!.tf < TF_THRESHOLD);
  return {
    id, label, coverage, betaRatio, points,
    tfAt: [12, 24, 36].map((m) => ({ months: m, tf: at(points, Math.round((m / 12) * 52)) })),
    tfAtImpact: at(points, impactWeek),
    weeksBelowThreshold: below ? below.week : null,
    reboundWeek: rebound ? rebound.week : null,
    tfEnd: points[points.length - 1]!.tf,
  };
}

export function inputsFor(l: LgaFindings): TransmissionInputs {
  const measured = l.lastTf?.tf_prevalence ?? null;
  const tf = measured ?? l.indicativeTf?.value ?? TF_PRIOR;
  const cov = l.coverage.pct;
  const conditions: Conditions = {
    cleanFace: l.cleanFace.pct,
    flies: l.noFlies.pct == null ? null : 100 - l.noFlies.pct,
    openDefecation: l.openDefecation.pct,
    unimprovedWater: l.unimprovedWater.pct,
  };
  return {
    tf, tfBasis: measured != null ? "measured" : l.indicativeTf ? "modelled" : "prior", tfYear: l.lastTf?.survey_year ?? null,
    coverage: cov ?? COVERAGE_TARGET, coverageBasis: cov != null ? "observed" : "target",
    coverageLow: l.coverage.low ?? (cov ?? COVERAGE_TARGET) - 5, coverageHigh: l.coverage.high ?? (cov ?? COVERAGE_TARGET) + 5,
    conditions, hasHygieneData: Object.values(conditions).some((v) => v != null),
    households: l.households, childrenObserved: l.childrenObserved,
  };
}

// Findings objects are rebuilt whenever the feed or filters change, so a result
// held against one is never stale and is released with it.
const RESULTS = new WeakMap<LgaFindings, TransmissionResult>();

/** Run the three programme scenarios for one LGA (held per findings object). */
export function runTransmissionModel(l: LgaFindings): TransmissionResult {
  const held = RESULTS.get(l);
  if (held) return held;
  const result = compute(l);
  RESULTS.set(l, result);
  return result;
}

function compute(l: LgaFindings): TransmissionResult {
  const inputs = inputsFor(l);
  const base = calibrate(inputs.tf);
  // Transmission is never taken below what the LGA's own survey record requires.
  const fit = inputs.tfBasis === "measured" ? fitHistory(l.surveys) : null;
  const latest = fit?.intervals[fit.intervals.length - 1] ?? null;
  const carried = !!latest && latest.to.survey_year === inputs.tfYear && latest.to.tf_prevalence === inputs.tf && latest.beta > base.beta * 1.001;
  const calibration: Calibration = carried ? { beta: latest!.beta, r0: r0Of(latest!.beta), state: base.state, setPointTf: latest!.sustainedTf } : base;
  const history = { fit, carried, equilibriumBeta: base.beta, lift: calibration.beta / base.beta };
  const modifier = transmissionModifier(inputs.conditions);
  const betaRatioTarget = transmissionModifier(targetConditions(inputs.conditions)).total / modifier.total;
  // The campaign under supervision is round 1 (week 0); later rounds are annual.
  const rounds = Math.max(1, whoRounds(inputs.tf));
  const roundWeeks = Array.from({ length: rounds }, (_, k) => k * 52);
  const lastRound = roundWeeks[roundWeeks.length - 1];
  const impactWeek = lastRound! + MODEL.impactLagWeeks;
  const horizonWeeks = Math.max(156, lastRound! + 104);
  const run = (coveragePct: number, betaRatio: number, efficacy = MODEL.efficacy, weeks = horizonWeeks, withRounds = true) =>
    simulate({ start: calibration.state, beta: calibration.beta * betaRatio, weeks, roundWeeks: withRounds ? roundWeeks : [], coverage: coveragePct / 100, efficacy });

  const targetCov = Math.max(inputs.coverage, COVERAGE_TARGET);
  const scenarios: Scenario[] = [
    summarise("none", "No further treatment", 0, 1, run(0, 1, MODEL.efficacy, horizonWeeks, false), impactWeek, null),
    summarise("observed", inputs.coverageBasis === "observed" ? "Scheduled rounds at observed uptake" : "Scheduled rounds at 80% uptake (none observed)", inputs.coverage, 1, run(inputs.coverage, 1), impactWeek, lastRound!),
    summarise("target", "Scheduled rounds at ≥ 80% uptake with F&E targets met", targetCov, betaRatioTarget, run(targetCov, betaRatioTarget), impactWeek, lastRound!),
  ];

  // Sensitivity band on the observed-uptake scenario: uptake confidence limits × efficacy range.
  const best = run(Math.min(100, inputs.coverageHigh), 1, MODEL.efficacyRange[1]);
  const worst = run(Math.max(0, inputs.coverageLow), 1, MODEL.efficacyRange[0]);
  const band = best.map((p, k) => ({ week: p.week, low: p.tf, high: worst[k]!.tf }));

  // Lowest uptake that brings TF under 5% at the impact survey (bisection on a monotone response).
  const impactTf = (cov: number) => tfAtWeek(calibration.state, calibration.beta, roundWeeks, cov / 100, MODEL.efficacy, impactWeek);
  let requiredCoverage: number | null = null;
  if (impactTf(0) < TF_THRESHOLD) requiredCoverage = 0;
  else if (impactTf(100) < TF_THRESHOLD) {
    let lo = 0, hi = 100;
    for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (impactTf(mid) < TF_THRESHOLD) hi = mid; else lo = mid; }
    requiredCoverage = hi;
  }

  return { key: l.key, state: l.state, lga: l.lga, inputs, calibration, history, modifier, betaRatioTarget, rounds, roundWeeks, impactWeek, horizonWeeks, scenarios, band, requiredCoverage };
}
