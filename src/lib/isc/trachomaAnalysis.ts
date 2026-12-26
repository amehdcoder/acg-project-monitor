/**
 * Trachoma (SAFE strategy) analysis for the Integrated Supervisory Checklist.
 *
 * Follows WHO trachoma-elimination conventions:
 *  - TF is measured in children 1–9 years; elimination threshold TF < 5% per
 *    evaluation unit (here: LGA). TT threshold < 0.2% in people aged ≥ 15 years.
 *  - Azithromycin MDA rounds before the next impact survey follow the last TF:
 *    5–9.9% → 1, 10–29.9% → 3, 30–49.9% → 5, ≥ 50% → 7 (WHO/AFRO practice).
 *  - Clean face = no ocular AND no nasal discharge (WHO F component sign).
 *  - Proportions use a household-cluster ratio estimator (children are
 *    clustered in households) with a 95% Wald interval on that variance.
 *
 * Forecasts are transparent scenario models, never survey substitutes:
 * TF_k = TF_last × Π (1 − ε · coverage · fFactor), with ε calibrated from the
 * LGA's own survey history with recorded MDA rounds, else a stated planning prior.
 */

export const TF_THRESHOLD = 5; // %
export const TT_THRESHOLD = 0.2; // % in ≥ 15 years
export const COVERAGE_TARGET = 80; // % WHO minimum azithromycin coverage
export const CLEAN_FACE_BENCHMARK = 80; // % programme benchmark
/** Per-round relative TF reduction at full coverage and average face hygiene (prior). */
export const EPSILON_PRIOR = 0.45;
export const EPSILON_RANGE: [number, number] = [0.3, 0.6];
/** Reference TF for an endemic, untreated unit when no survey exists. */
export const TF_PRIOR = 9;
/** Pooled odds ratio of TF with an unclean face (systematic reviews ≈ 2–3). */
export const UNCLEAN_FACE_OR = 2.3;

export interface TrachomaSurvey {
  id?: string | undefined;
  state: string;
  lga: string;
  survey_year: number;
  survey_type: string;
  tf_prevalence: number | null;
  tf_ci_low?: number | null | undefined;
  tf_ci_high?: number | null | undefined;
  tt_prevalence: number | null;
  mda_rounds_since?: number | null | undefined;
  source?: string | null | undefined;
  notes?: string | null | undefined;
}

export type Row = Record<string, unknown>;

const s = (v: unknown) => String(v ?? "").trim();
export const areaKey = (state: unknown, lga: unknown) =>
  `${s(state).toLowerCase().replace(/[^a-z0-9]/g, "")}|${s(lga).toLowerCase().replace(/[^a-z0-9]/g, "")}`;

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

export function isTrachomaCampaign(v: unknown): boolean {
  return /trachoma/i.test(s(v));
}

/** Ratio estimate p = Σy / Σn with household-cluster variance; null when n = 0. */
export interface Estimate { num: number; den: number; clusters: number; pct: number | null; low: number | null; high: number | null }
export function clusterRatio(pairs: [number, number][]): Estimate {
  const used = pairs.filter(([, n]) => n > 0);
  const num = used.reduce((t, [y]) => t + y, 0);
  const den = used.reduce((t, [, n]) => t + n, 0);
  const k = used.length;
  if (!den) return { num, den, clusters: k, pct: null, low: null, high: null };
  const p = num / den;
  let se = 0;
  if (k > 1) {
    const ss = used.reduce((t, [y, n]) => t + (y - p * n) ** 2, 0);
    se = Math.sqrt((k / (k - 1)) * ss) / den;
  } else se = Math.sqrt((p * (1 - p)) / den);
  const clamp = (x: number) => Math.min(100, Math.max(0, x * 100));
  return { num, den, clusters: k, pct: p * 100, low: clamp(p - 1.96 * se), high: clamp(p + 1.96 * se) };
}

/** WHO-recommended azithromycin rounds before the next impact survey. */
export function whoRounds(tf: number): number {
  if (tf < 5) return 0;
  if (tf < 10) return 1;
  if (tf < 30) return 3;
  if (tf < 50) return 5;
  return 7;
}
export function whoAction(tf: number | null, tt: number | null): string {
  const parts: string[] = [];
  if (tf == null) parts.push("No TF survey on record: schedule a population-based prevalence survey (baseline or impact) before deciding MDA stop/continue.");
  else if (tf < TF_THRESHOLD) parts.push("TF below 5%: stop azithromycin MDA and plan a pre-validation surveillance survey (TSS) at least 2 years later.");
  else parts.push(`TF ${tf.toFixed(1)}%: ${whoRounds(tf)} annual azithromycin round(s) at ≥80% coverage, with F&E, then an impact survey.`);
  if (tt != null) parts.push(tt < TT_THRESHOLD
    ? "TT below 0.2% (≥15 years): maintain case-finding and surgery capacity."
    : `TT ${tt.toFixed(2)}% (≥15 years) above 0.2%: intensify TT case-finding and surgery; azithromycin does not reduce existing TT.`);
  return parts.join(" ");
}

const label = (v: unknown, resolve: (f: string, v: unknown) => string, f: string) => resolve(f, v).toLowerCase();

export interface LgaFindings {
  key: string; state: string; lga: string;
  households: number; householdsWithChildren: number; childrenReported: number; childrenObserved: number;
  cleanFace: Estimate; eye: Estimate; nasal: Estimate; noFlies: Estimate; hands: Estimate; nails: Estimate; clothes: Estimate;
  coverage: Estimate; offered: Estimate;
  openDefecation: Estimate; unimprovedWater: Estimate; poorWaste: Estimate;
  surveys: TrachomaSurvey[];
  lastTf: TrachomaSurvey | null; lastTt: TrachomaSurvey | null;
  evidence: "measured" | "modelled";
  drivers: Driver[];
  forecast: ForecastPoint[];
  ttForecast: { year: number; value: number; basis: string } | null;
  epsilon: { value: number; basis: string; source: "recorded" | "prior" };
  indicativeTf: { value: number; low: number; high: number } | null;
  trend: { annualChange: number; basis: string } | null;
  action: string;
}

export interface Driver { id: string; label: string; value: number | null; benchmark: string; severity: number; explanation: string }
export interface ForecastPoint { round: number; year: number; tf: number; low: number; high: number; belowThreshold: boolean }

export interface Association { id: string; bit: number; factor: string; exposedPct: number | null; prevalenceRatio: number | null; low: number | null; high: number | null; paf: number | null; households: number }

/** Aggregated household exposure pattern; bit positions match Association.bit. */
export interface RiskHousehold { mask: number; knownMask: number; children: number; unclean: number }

export interface TrachomaAnalysis {
  lgas: LgaFindings[];
  totals: { households: number; childrenObserved: number; lgas: number; measuredLgas: number; cleanFace: Estimate; noFlies: Estimate; coverage: Estimate };
  associations: Association[];
  riskHouseholds: RiskHousehold[];
}

type Resolve = (field: string, raw: unknown) => string;

interface Bucket { rows: Row[]; state: string; lga: string }

function householdFlags(r: Row, resolve: Resolve) {
  const latrine = label(r["What_type_of_Laterin_our_school_household"], resolve, "What_type_of_Laterin_our_school_household");
  const water = label(r["What_water_source_i_your_class_household"], resolve, "What_water_source_i_your_class_household");
  const waste = label(r["How_do_you_Dispose_D_your_class_household"], resolve, "How_do_you_Dispose_D_your_class_household");
  return {
    od: latrine ? /bush|no facilit|open/.test(latrine) : null,
    water: water ? /unprotected|surface/.test(water) : null,
    waste: waste ? /bush|floor|gutter/.test(waste) && !/septic/.test(waste) : null,
  };
}

function swallowState(r: Row, resolve: Resolve): [number, number] {
  const sw = label(r["swallow"], resolve, "swallow");
  const of = label(r["Were_you_OFFERED_the_medicine_s"], resolve, "Were_you_OFFERED_the_medicine_s");
  // Only a full dose counts: "Swallowed (but not all offered)" is an incomplete treatment.
  if (sw) return [sw.startsWith("swallowed") && !/not all/.test(sw) ? 1 : 0, 1];
  if (of.startsWith("not offered")) return [0, 1];
  return [0, 0];
}

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

export interface SurveyInterval { key: string; state: string; lga: string; from: TrachomaSurvey; to: TrachomaSurvey; years: number; recorded: number | null; whoReference: number }

/** Consecutive TF surveys of each LGA: the intervals over which MDA rounds are counted. */
export function surveyIntervals(surveys: TrachomaSurvey[]): SurveyInterval[] {
  const by = new Map<string, TrachomaSurvey[]>();
  for (const sv of surveys) {
    if (sv.tf_prevalence == null) continue;
    const k = areaKey(sv.state, sv.lga);
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push(sv);
  }
  const out: SurveyInterval[] = [];
  for (const [key, list] of by) {
    list.sort((a, b) => a.survey_year - b.survey_year);
    for (let i = 1; i < list.length; i++) {
      const from = list[i - 1], to = list[i], years = to!.survey_year - from!.survey_year;
      if (years <= 0) continue;
      // Reference only: the WHO recommendation is never substituted for the actual count.
      const whoReference = Math.max(0, Math.min(whoRounds(from!.tf_prevalence!), Math.floor(years)));
      out.push({ key, state: to!.state, lga: to!.lga, from: from!, to: to!, years, recorded: to!.mda_rounds_since ?? null, whoReference });
    }
  }
  return out.sort((a, b) => a.state.localeCompare(b.state) || a.lga.localeCompare(b.lga) || a.to.survey_year - b.to.survey_year);
}

export type EpsilonSource = "recorded" | "prior";
function epsilonFor(surveys: TrachomaSurvey[]): { value: number; basis: string; source: EpsilonSource } {
  const pairs = surveyIntervals(surveys).reverse(); // most recent interval first
  const calibrate = (p: SurveyInterval, rounds: number, weight: number) => {
    const ratio = Math.max(0.01, p.to.tf_prevalence! / p.from.tf_prevalence!);
    const perRound = 1 - Math.pow(ratio, 1 / rounds);
    // Historical coverage is taken as the 80% target when unrecorded; the local estimate is blended with the prior.
    const eLocal = Math.min(0.9, Math.max(-0.2, perRound / 0.8));
    return { perRound, value: Math.min(0.85, Math.max(0.05, (weight * eLocal + EPSILON_PRIOR) / (weight + 1))) };
  };
  const usable = (p: SurveyInterval) => p.from.tf_prevalence! > 0;
  const rec = pairs.find((p) => usable(p) && (p.recorded ?? 0) > 0);
  if (rec) {
    const c = calibrate(rec, rec.recorded!, 2);
    return { value: c.value, source: "recorded", basis: `Calibrated from this LGA's ${rec.from.survey_year}→${rec.to.survey_year} surveys (${rec.recorded} actual round(s); observed ${(c.perRound * 100).toFixed(0)}% ${c.perRound >= 0 ? "decline" : "rise"} per round), blended with the prior.` };
  }
  const unknown = pairs.find((p) => usable(p) && p.recorded == null);
  if (unknown) {
    return { value: EPSILON_PRIOR, source: "prior", basis: `Actual MDA rounds for ${unknown.from.survey_year}→${unknown.to.survey_year} are unknown. The observed TF change (${unknown.from.tf_prevalence}% → ${unknown.to.tf_prevalence}%) is not converted into a per-round effect; the ${(EPSILON_PRIOR * 100).toFixed(0)}% planning prior applies. Enter the actual count to calibrate this interval.` };
  }
  return { value: EPSILON_PRIOR, source: "prior", basis: `No paired surveys with a recorded positive MDA-round count are usable for calibration: planning prior of ${(EPSILON_PRIOR * 100).toFixed(0)}% TF reduction per round at full coverage.` };
}

function trendOf(surveys: TrachomaSurvey[]): { annualChange: number; basis: string } | null {
  const tf = surveys.filter((x) => x.tf_prevalence != null && x.tf_prevalence > 0).sort((a, b) => a.survey_year - b.survey_year);
  if (tf.length < 2) return null;
  const a = tf[0], b = tf[tf.length - 1];
  const years = b!.survey_year - a!.survey_year;
  if (years <= 0) return null;
  const annual = Math.pow(b!.tf_prevalence! / a!.tf_prevalence!, 1 / years) - 1;
  return { annualChange: annual * 100, basis: `${a!.survey_year} ${a!.tf_prevalence}% → ${b!.survey_year} ${b!.tf_prevalence}% (${tf.length} surveys)` };
}

/** Hygiene modifier: better face washing amplifies the effect of each MDA round. */
export function faceFactor(cleanPct: number | null): number {
  if (cleanPct == null) return 1;
  return 0.8 + 0.4 * Math.min(1, Math.max(0, cleanPct / 100));
}

export function forecastTf(lastTf: number, startYear: number, coveragePct: number | null, cleanPct: number | null, epsilon: number, rounds: number): ForecastPoint[] {
  const cov = (coveragePct ?? COVERAGE_TARGET) / 100;
  const f = faceFactor(cleanPct);
  const out: ForecastPoint[] = [];
  let mid = lastTf, lo = lastTf, hi = lastTf;
  const eLo = Math.min(epsilon, EPSILON_RANGE[0]) , eHi = Math.max(epsilon, EPSILON_RANGE[1]);
  for (let k = 1; k <= rounds; k++) {
    mid *= Math.max(0, 1 - epsilon * cov * f);
    lo *= Math.max(0, 1 - eHi * Math.min(1, cov + 0.05) * f);
    hi *= Math.max(0, 1 - eLo * Math.max(0, cov - 0.05) * f);
    out.push({ round: k, year: startYear + k, tf: mid, low: lo, high: hi, belowThreshold: hi < TF_THRESHOLD });
  }
  return out;
}

/** Indicative (modelled) TF when no survey exists: prior adjusted by observed face hygiene. */
export function indicativeTf(cleanPct: number | null, coveragePct: number | null): { value: number; low: number; high: number } | null {
  if (cleanPct == null) return null;
  const unclean = 1 - cleanPct / 100;
  const refUnclean = 0.4;
  const rel = (unclean * UNCLEAN_FACE_OR + (1 - unclean)) / (refUnclean * UNCLEAN_FACE_OR + (1 - refUnclean));
  let v = TF_PRIOR * rel;
  if (coveragePct != null) v *= 1 - EPSILON_PRIOR * (coveragePct / 100) * faceFactor(cleanPct);
  return { value: v, low: v * 0.5, high: Math.min(100, v * 1.8) };
}

function drivers(f: Omit<LgaFindings, "drivers" | "forecast" | "action" | "ttForecast" | "epsilon" | "indicativeTf" | "trend">, trend: LgaFindings["trend"], epsilon: number): Driver[] {
  const out: Driver[] = [];
  const gap = (v: number | null, target: number) => (v == null ? 0 : Math.max(0, (target - v) / target));
  const cov = f.coverage.pct;
  if (cov != null && cov < COVERAGE_TARGET) out.push({ id: "coverage", label: "Insufficient azithromycin coverage (A)", value: cov, benchmark: "≥ 80% swallowed", severity: gap(cov, COVERAGE_TARGET) * 1.3, explanation: `Only ${cov.toFixed(0)}% of interviewed households confirmed swallowing; below 80% transmission rebounds between rounds.` });
  const cf = f.cleanFace.pct;
  if (cf != null && cf < CLEAN_FACE_BENCHMARK) out.push({ id: "face", label: "Poor facial cleanliness (F)", value: cf, benchmark: "≥ 80% clean faces", severity: gap(cf, CLEAN_FACE_BENCHMARK) * 1.2, explanation: `${cf.toFixed(0)}% of observed children 1–9 had faces free of ocular and nasal discharge; discharge carries C. trachomatis between children.` });
  const nf = f.noFlies.pct;
  if (nf != null && nf < 90) out.push({ id: "flies", label: "Eye-seeking flies on faces (E)", value: 100 - nf, benchmark: "< 10% with flies", severity: Math.min(1, (100 - nf) / 40), explanation: `${(100 - nf).toFixed(0)}% of children had flies on the face at the visit (Musca sorbens is a mechanical vector).` });
  const od = f.openDefecation.pct;
  if (od != null && od > 10) out.push({ id: "sanitation", label: "Open defecation / no latrine (E)", value: od, benchmark: "< 10% households", severity: Math.min(1, od / 50), explanation: `${od.toFixed(0)}% of households use no facility or the bush; exposed faeces are the main breeding site of eye-seeking flies.` });
  const uw = f.unimprovedWater.pct;
  if (uw != null && uw > 20) out.push({ id: "water", label: "Unimproved water source (E)", value: uw, benchmark: "< 20% households", severity: Math.min(1, uw / 60) * 0.8, explanation: `${uw.toFixed(0)}% rely on unprotected or surface water, limiting face washing.` });
  const ha = f.hands.pct;
  if (ha != null && ha < 70) out.push({ id: "hygiene", label: "Poor hand and personal hygiene (F)", value: ha, benchmark: "≥ 70% clean hands", severity: gap(ha, 70) * 0.7, explanation: `${ha.toFixed(0)}% of children had clean hands; hand-to-eye contact sustains transmission.` });
  if (trend && trend.annualChange > -5 && (f.lastTf?.tf_prevalence ?? 0) >= TF_THRESHOLD) out.push({ id: "persistence", label: "Persistent or recrudescent TF", value: trend.annualChange, benchmark: "Sustained annual decline", severity: 0.9, explanation: `TF changed ${trend.annualChange.toFixed(1)}% per year (${trend.basis}) despite MDA — investigate coverage quality, cross-border movement and F&E.` });
  if (epsilon < 0.25) out.push({ id: "response", label: "Weak response to past MDA rounds", value: epsilon * 100, benchmark: "≈ 45% decline per round", severity: 0.6, explanation: "Past surveys show a smaller than expected decline per round." });
  return out.sort((a, b) => b.severity - a.severity);
}

export function ttForecastFor(surveys: TrachomaSurvey[], year: number): LgaFindings["ttForecast"] {
  const tt = surveys.filter((x) => x.tt_prevalence != null).sort((a, b) => a.survey_year - b.survey_year);
  if (!tt.length) return null;
  const last = tt[tt.length - 1];
  if (tt.length >= 2 && tt[0]!.tt_prevalence! > 0 && last!.tt_prevalence! > 0 && last!.survey_year > tt[0]!.survey_year) {
    const r = Math.pow(last!.tt_prevalence! / tt[0]!.tt_prevalence!, 1 / (last!.survey_year - tt[0]!.survey_year));
    const yrs = Math.max(0, year - last!.survey_year);
    return { year, value: last!.tt_prevalence! * Math.pow(r, yrs), basis: `Log-linear trend across ${tt.length} TT surveys (${((r - 1) * 100).toFixed(1)}% per year).` };
  }
  return { year, value: last!.tt_prevalence!, basis: "Single TT survey carried forward: TT declines only with surgery and case management, not azithromycin." };
}

export function analyseTrachoma(respondents: Row[], surveys: TrachomaSurvey[], resolve: Resolve, currentYear = new Date().getFullYear()): TrachomaAnalysis {
  const buckets = new Map<string, Bucket>();
  for (const r of respondents) {
    if (!isTrachomaCampaign(resolve("MDA_Campaign_Type", r["MDA_Campaign_Type"]) || r["MDA_Campaign_Type"])) continue;
    const state = resolve("State", r["State"]) || s(r["State"]), lga = resolve("LGA", r["LGA"]) || s(r["LGA"]);
    if (!lga) continue;
    const k = areaKey(state, lga);
    let b = buckets.get(k);
    if (!b) { b = { rows: [], state, lga }; buckets.set(k, b); }
    b.rows.push(r);
  }
  // A survey whose LGA spelling differs by one letter from the form's (e.g. Geidan / Geidam) joins
  // that LGA, but only when the LGA has no survey under its own spelling and no second near-spelled
  // survey name competes for it. Otherwise two real LGAs with similar names (Yunusari / Yusufari)
  // would share each other's results.
  const surveyKeys = new Set(surveys.map((sv) => areaKey(sv.state, sv.lga)));
  const linked = new Map<string, string>();
  const claims = new Map<string, number>();
  for (const k of surveyKeys) {
    if (buckets.has(k)) continue;
    const [st, lg] = k.split("|");
    if (lg!.length < 4) continue;
    const near = [...buckets.keys()].filter((bk) => { const [bs, bl] = bk.split("|"); return bs === st && !surveyKeys.has(bk) && editDistance(lg!, bl!) === 1; });
    if (near.length !== 1) continue;
    linked.set(k, near[0]!);
    claims.set(near[0]!, (claims.get(near[0]!) ?? 0) + 1);
  }
  const resolveKey = (k: string) => { const to = linked.get(k); return to && claims.get(to) === 1 ? to : k; };
  const surveyByArea = new Map<string, TrachomaSurvey[]>();
  for (const sv of surveys) {
    const k = resolveKey(areaKey(sv.state, sv.lga));
    if (!surveyByArea.has(k)) surveyByArea.set(k, []);
    surveyByArea.get(k)!.push(sv);
  }

  const all: Row[] = [];
  const lgas: LgaFindings[] = [];
  for (const [key, b] of buckets) {
    all.push(...b.rows);
    const pairs = (yes: string, no: string) => b.rows.map((r) => [n(r[yes]), n(r[yes]) + n(r[no])] as [number, number]);
    const flags = b.rows.map((r) => householdFlags(r, resolve));
    const flagEst = (k: "od" | "water" | "waste") => clusterRatio(flags.filter((f) => f[k] != null).map((f) => [f[k] ? 1 : 0, 1]));
    const sv = (surveyByArea.get(key) ?? []).sort((a, c) => a.survey_year - c.survey_year);
    const lastTf = [...sv].reverse().find((x) => x.tf_prevalence != null) ?? null;
    const lastTt = [...sv].reverse().find((x) => x.tt_prevalence != null) ?? null;
    const base = {
      key, state: b.state, lga: b.lga,
      households: b.rows.length,
      householdsWithChildren: b.rows.filter((r) => s(r["Do_you_have_Children_1_9_Years"]).toLowerCase() === "yes").length,
      childrenReported: b.rows.reduce((t, r) => t + n(r["How_many_Children_1_re_in_this_household"]), 0),
      childrenObserved: b.rows.reduce((t, r) => t + n(r["fc_n"]), 0),
      cleanFace: clusterRatio(b.rows.map((r) => [n(r["fc_clean_face"]), n(r["fc_face_known"])])),
      eye: clusterRatio(pairs("fc_eye_yes", "fc_eye_no")),
      nasal: clusterRatio(pairs("fc_nasal_yes", "fc_nasal_no")),
      noFlies: clusterRatio(pairs("fc_flies_yes", "fc_flies_no")),
      hands: clusterRatio(pairs("fc_hands_yes", "fc_hands_no")),
      nails: clusterRatio(pairs("fc_nails_yes", "fc_nails_no")),
      clothes: clusterRatio(pairs("fc_clothes_yes", "fc_clothes_no")),
      coverage: clusterRatio(b.rows.map((r) => swallowState(r, resolve))),
      offered: clusterRatio(b.rows.map((r) => {
        const o = label(r["Were_you_OFFERED_the_medicine_s"], resolve, "Were_you_OFFERED_the_medicine_s");
        return o ? [o.startsWith("offered") ? 1 : 0, 1] : [0, 0];
      })),
      openDefecation: flagEst("od"), unimprovedWater: flagEst("water"), poorWaste: flagEst("waste"),
      surveys: sv, lastTf, lastTt,
      evidence: (lastTf ? "measured" : "modelled") as LgaFindings["evidence"],
    };
    const epsilon = epsilonFor(sv);
    const trend = trendOf(sv);
    const tf = lastTf?.tf_prevalence ?? null;
    const rounds = tf != null ? Math.max(3, whoRounds(tf)) : 3;
    const forecast = tf != null ? forecastTf(tf, Math.max(lastTf!.survey_year, currentYear - 1), base.coverage.pct, base.cleanFace.pct, epsilon.value, rounds) : [];
    lgas.push({
      ...base, epsilon, trend, forecast,
      drivers: drivers(base, trend, epsilon.value),
      ttForecast: ttForecastFor(sv, currentYear + 1),
      indicativeTf: tf == null ? indicativeTf(base.cleanFace.pct, base.coverage.pct) : null,
      action: whoAction(tf, lastTt?.tt_prevalence ?? null),
    });
  }
  lgas.sort((a, c) => (c.drivers[0]?.severity ?? 0) - (a.drivers[0]?.severity ?? 0) || a.lga.localeCompare(c.lga));

  // Pooled household-level associations: prevalence ratio of unclean faces by exposure.
  // Evaluate each exposure once; the same aggregated patterns drive joint PR/PAF scenarios.
  const assoc: Association[] = [];
  const withKids = all.filter((r) => n(r["fc_face_known"]) > 0);
  const exposures: { id: string; factor: string; test: (r: Row) => boolean | null }[] = [
    { id: "open-defecation", factor: "Open defecation / no latrine", test: (r) => householdFlags(r, resolve).od },
    { id: "unimproved-water", factor: "Unimproved water source", test: (r) => householdFlags(r, resolve).water },
    { id: "waste-water", factor: "Dirty water disposed around dwelling", test: (r) => householdFlags(r, resolve).waste },
    { id: "flies", factor: "Flies seen on a child's face", test: (r) => (n(r["fc_flies_yes"]) + n(r["fc_flies_no"]) ? n(r["fc_flies_no"]) > 0 : null) },
    { id: "mda-not-swallowed", factor: "Household did not swallow MDA", test: (r) => { const [y, d] = swallowState(r, resolve); return d ? y === 0 : null; } },
  ];
  const evaluated = withKids.map((r) => ({
    flags: exposures.map((e) => e.test(r)),
    children: n(r["fc_face_known"]),
    unclean: n(r["fc_face_known"]) - n(r["fc_clean_face"]),
  }));
  const riskHouseholds: RiskHousehold[] = evaluated.map((r) => {
    let mask = 0, knownMask = 0;
    r.flags.forEach((flag, i) => {
      if (flag == null) return;
      knownMask |= 1 << i;
      if (flag) mask |= 1 << i;
    });
    return { mask, knownMask, children: r.children, unclean: r.unclean };
  });
  for (const [i, e] of exposures.entries()) {
    const bit = 1 << i;
    let a = 0, an = 0, c = 0, cn = 0, h = 0, exposedHouseholds = 0;
    for (const r of evaluated) {
      const x = r.flags[i]; if (x == null) continue; h++;
      if (x) { a += r.unclean; an += r.children; exposedHouseholds++; } else { c += r.unclean; cn += r.children; }
    }
    const exposedPct = h ? (exposedHouseholds / h) * 100 : null;
    if (!an || !cn || !a || !c) { assoc.push({ id: e.id, bit, factor: e.factor, exposedPct, prevalenceRatio: null, low: null, high: null, paf: null, households: h }); continue; }
    const pr = (a / an) / (c / cn);
    const se = Math.sqrt(1 / a - 1 / an + 1 / c - 1 / cn);
    const pe = an / (an + cn);
    const paf = pr > 1 ? (pe * (pr - 1)) / (1 + pe * (pr - 1)) * 100 : 0;
    assoc.push({ id: e.id, bit, factor: e.factor, exposedPct, prevalenceRatio: pr, low: pr * Math.exp(-1.96 * se), high: pr * Math.exp(1.96 * se), paf, households: h });
  }
  assoc.sort((x, y) => (y.paf ?? -1) - (x.paf ?? -1));

  return {
    lgas,
    associations: assoc,
    riskHouseholds,
    totals: {
      households: all.length,
      childrenObserved: all.reduce((t, r) => t + n(r["fc_n"]), 0),
      lgas: lgas.length,
      measuredLgas: lgas.filter((l) => l.evidence === "measured").length,
      cleanFace: clusterRatio(all.map((r) => [n(r["fc_clean_face"]), n(r["fc_face_known"])])),
      noFlies: clusterRatio(all.map((r) => [n(r["fc_flies_yes"]), n(r["fc_flies_yes"]) + n(r["fc_flies_no"])])),
      coverage: clusterRatio(all.map((r) => swallowState(r, resolve))),
    },
  };
}

// ---------------------------------------------------------------------------
// Deep-dive inferences against WHO elimination thresholds (TF < 5%, TT < 0.2%)
// ---------------------------------------------------------------------------

export type EliminationStatus = "both-met" | "tf-met-tt-above" | "tf-met-tt-unknown" | "tf-above" | "unmeasured-high" | "unmeasured-low" | "no-evidence";
export const STATUS_LABEL: Record<EliminationStatus, string> = {
  "both-met": "Both WHO thresholds met",
  "tf-met-tt-above": "TF met · TT above 0.2%",
  "tf-met-tt-unknown": "TF met · TT not surveyed",
  "tf-above": "TF ≥ 5% · active transmission",
  "unmeasured-high": "No survey · modelled TF ≥ 5%",
  "unmeasured-low": "No survey · modelled TF < 5%",
  "no-evidence": "No survey or observations",
};

export function eliminationStatus(l: LgaFindings): EliminationStatus {
  const tf = l.lastTf?.tf_prevalence ?? null, tt = l.lastTt?.tt_prevalence ?? null;
  if (tf == null) return l.indicativeTf ? (l.indicativeTf.value >= TF_THRESHOLD ? "unmeasured-high" : "unmeasured-low") : "no-evidence";
  if (tf >= TF_THRESHOLD) return "tf-above";
  if (tt == null) return "tf-met-tt-unknown";
  return tt < TT_THRESHOLD ? "both-met" : "tf-met-tt-above";
}

export interface SupervisionReadiness { visits: number; cddTrained: number | null; inventory: number | null; register: number | null; dosePole: number | null; sufficient: number | null; sae: number }

export function supervisionByLga(parents: Row[], resolve: Resolve): Map<string, SupervisionReadiness> {
  const acc = new Map<string, { visits: number; sae: number; f: Record<string, [number, number]> }>();
  const fields = { cddTrained: "Has_CDI_CDD_been_trained", inventory: "Is_Medicine_Inventory_Availabl", register: "Is_Treatment_Register_Availabl", dosePole: "Is_Dose_Pole_Available", sufficient: "Does_CDI_CDD_have_sufficient_d" } as const;
  for (const p of parents) {
    if (!isTrachomaCampaign(resolve("MDA_Campaign_Type", p["MDA_Campaign_Type"]) || p["MDA_Campaign_Type"])) continue;
    const k = areaKey(resolve("State", p["State"]) || p["State"], resolve("LGA", p["LGA"]) || p["LGA"]);
    let a = acc.get(k);
    if (!a) { a = { visits: 0, sae: 0, f: {} }; acc.set(k, a); }
    a.visits++;
    if (/^yes/i.test(resolve("Any_SAE_Complain", p["Any_SAE_Complain"]))) a.sae++;
    for (const [key, field] of Object.entries(fields)) {
      const v = resolve(field, p[field]).toLowerCase();
      if (!v) continue;
      const t = (a.f[key] ??= [0, 0]);
      t[1]++; if (v.startsWith("yes")) t[0]++;
    }
  }
  const out = new Map<string, SupervisionReadiness>();
  for (const [k, a] of acc) {
    const r = (key: string) => (a.f[key]?.[1] ? (a.f[key][0] / a.f[key][1]) * 100 : null);
    out.set(k, { visits: a.visits, sae: a.sae, cddTrained: r("cddTrained"), inventory: r("inventory"), register: r("register"), dosePole: r("dosePole"), sufficient: r("sufficient") });
  }
  return out;
}

export interface Insight { id: string; tone: "critical" | "warning" | "positive" | "info"; title: string; finding: string; implication: string; lgas: string[] }

const names = (ls: LgaFindings[]) => ls.map((l) => `${l.lga} (${l.state})`);
const list = (ls: LgaFindings[], max = 6) => { const n = names(ls); return n.length > max ? `${n.slice(0, max).join(", ")} and ${n.length - max} more` : n.join(", "); };

export function trachomaInsights(a: TrachomaAnalysis, readiness: Map<string, SupervisionReadiness>): Insight[] {
  const out: Insight[] = [];
  const by = (s: EliminationStatus) => a.lgas.filter((l) => eliminationStatus(l) === s);
  const active = by("tf-above"), both = by("both-met"), ttBack = by("tf-met-tt-above"), ttUnknown = by("tf-met-tt-unknown"), modHigh = by("unmeasured-high");

  if (active.length) {
    const stalled = active.filter((l) => l.forecast.length && l.forecast[Math.min(whoRounds(l.lastTf!.tf_prevalence!), l.forecast.length) - 1]?.tf! >= TF_THRESHOLD);
    out.push({ id: "active", tone: "critical", title: `${active.length} LGA(s) above the TF 5% threshold`, lgas: names(active),
      finding: `Measured TF ≥ 5% in ${list(active)}. ${stalled.length ? `${stalled.length} of them (${list(stalled, 4)}) are not projected to fall below 5% within the WHO-recommended number of rounds at current coverage and face cleanliness.` : "All are projected to fall below 5% within the WHO-recommended rounds if current coverage and face cleanliness hold."}`,
      implication: "Continue annual azithromycin MDA at ≥ 80% coverage with F&E; LGAs not projected to reach 5% need coverage-quality investigation (missed groups, dosing) before the next impact survey." });
    const lowCov = active.filter((l) => l.coverage.pct != null && l.coverage.pct < COVERAGE_TARGET);
    if (lowCov.length) out.push({ id: "active-coverage", tone: "critical", title: "Sub-optimal coverage where transmission persists", lgas: names(lowCov),
      finding: `In ${list(lowCov)}, under 80% of interviewed households swallowed azithromycin while TF remains ≥ 5%.`,
      implication: "Under-coverage is the most modifiable reason a TF ≥ 5% LGA fails its next impact survey; prioritise mop-up and absentee follow-up there." });
  }
  if (both.length) out.push({ id: "both", tone: "positive", title: `${both.length} LGA(s) meet both WHO elimination thresholds`, lgas: names(both),
    finding: `${list(both)} report TF < 5% and TT < 0.2%.`,
    implication: "Stop azithromycin MDA if not already stopped, plan the surveillance survey ≥ 2 years after the impact survey, and include these LGAs in the dossier for validation of elimination as a public-health problem." });
  if (ttBack.length) out.push({ id: "tt", tone: "warning", title: "TF controlled but TT backlog remains", lgas: names(ttBack),
    finding: `${list(ttBack)} have TF < 5% but TT ≥ 0.2% in people aged 15+.`,
    implication: "Elimination cannot be validated until TT falls below 0.2%: intensify community TT case-finding and surgery; further MDA will not reduce TT." });
  if (ttUnknown.length) out.push({ id: "tt-unknown", tone: "info", title: "TF below 5% but TT not surveyed", lgas: names(ttUnknown),
    finding: `${list(ttUnknown)} have TF < 5% with no TT estimate recorded.`,
    implication: "Record or conduct a TT survey (ages 15+); validation requires both indicators." });
  const recrud = a.lgas.filter((l) => (l.lastTf?.tf_prevalence ?? 99) < TF_THRESHOLD && ((l.cleanFace.pct ?? 100) < CLEAN_FACE_BENCHMARK || (l.noFlies.pct ?? 100) < 90 || (l.openDefecation.pct ?? 0) > 30));
  if (recrud.length) out.push({ id: "recrudescence", tone: "warning", title: "Recrudescence risk after reaching TF < 5%", lgas: names(recrud),
    finding: `${list(recrud)} are below 5% TF, yet supervision shows weak facial cleanliness, flies on faces or widespread open defecation.`,
    implication: "Without F&E, TF can rebound once MDA stops; keep hygiene promotion and sanitation follow-up going through to the surveillance survey." });
  if (modHigh.length) out.push({ id: "survey-gap", tone: "warning", title: "Probable transmission without a survey on record", lgas: names(modHigh),
    finding: `${list(modHigh)} have no TF survey, and household hygiene and coverage indicate a modelled TF of 5% or more.`,
    implication: "Record existing survey results or schedule a population-based prevalence survey; MDA stop/continue decisions need measured TF." });
  const unassessed = a.lgas.filter((l) => !l.lastTf && !modHigh.includes(l));
  const noObs = a.lgas.filter((l) => l.households > 0 && l.childrenObserved === 0);
  if (noObs.length) out.push({ id: "no-observations", tone: "warning", title: "No facial-cleanliness observations for children 1–9", lgas: names(noObs),
    finding: `${list(noObs)} have Trachoma household interviews but no child face, flies or hygiene observations, so the F component and a modelled TF cannot be assessed there.`,
    implication: "Collect with a form version that includes the children 1–9 observation questions; until then these LGAs are judged on medicine uptake, water and sanitation, and supervision readiness only." });
  const envRisk = a.lgas.filter((l) => !l.lastTf && ((l.openDefecation.pct ?? 0) > 10 || (l.unimprovedWater.pct ?? 0) > 20));
  if (envRisk.length) out.push({ id: "environment", tone: "warning", title: "Environmental risk where TF is not measured", lgas: names(envRisk),
    finding: `${envRisk.slice(0, 4).map((l) => `${l.lga}: ${[l.openDefecation.pct != null && l.openDefecation.pct > 10 ? `open defecation ${l.openDefecation.pct.toFixed(0)}% of households` : "", l.unimprovedWater.pct != null && l.unimprovedWater.pct > 20 ? `unimproved water ${l.unimprovedWater.pct.toFixed(0)}%` : ""].filter(Boolean).join(", ")}`).join("; ")}${envRisk.length > 4 ? `; and ${envRisk.length - 4} more` : ""}.`,
    implication: "Exposed faeces breed eye-seeking flies and scarce water limits face washing; prioritise sanitation and water follow-up (E) alongside MDA and confirm TF with a survey." });
  const readinessGaps = [...active, ...modHigh, ...unassessed].filter((l) => {
    const r = readiness.get(l.key);
    return r && [r.cddTrained, r.inventory, r.register, r.dosePole].some((v) => v != null && v < 80);
  });
  if (readinessGaps.length) {
    const detail = readinessGaps.slice(0, 4).map((l) => {
      const r = readiness.get(l.key)!;
      const gaps = [["CDDs trained", r.cddTrained], ["inventory available", r.inventory], ["register available", r.register], ["dose pole available", r.dosePole]].filter(([, v]) => v != null && (v as number) < 80).map(([n, v]) => `${n} ${(v as number).toFixed(0)}%`);
      return `${l.lga}: ${gaps.join(", ")}`;
    }).join("; ");
    out.push({ id: "readiness", tone: readinessGaps.some((l) => active.includes(l) || modHigh.includes(l)) ? "critical" : "warning", title: "Delivery-readiness gaps where TF is not confirmed below 5%", lgas: names(readinessGaps),
      finding: `Supervision visits in LGAs with TF ≥ 5% (measured or modelled) or no TF survey found readiness below 80%: ${detail}.`,
      implication: "Azithromycin is dosed by height with the dose pole; missing poles, untrained CDDs or absent registers directly lower effective coverage. Fix these before the next round." });
  }
  const saeL = a.lgas.filter((l) => (readiness.get(l.key)?.sae ?? 0) > 0);
  if (saeL.length) out.push({ id: "sae", tone: "info", title: "Adverse events reported in Trachoma campaigns", lgas: names(saeL),
    finding: `SAE complaints were recorded during supervision in ${list(saeL)}.`,
    implication: "Confirm reporting and management; unaddressed adverse events reduce acceptance and future coverage." });
  const strong = a.associations.filter((x) => x.low != null && x.low > 1).slice(0, 2);
  if (strong.length) out.push({ id: "drivers", tone: "info", title: "Strongest household drivers of unclean faces", lgas: [],
    finding: strong.map((x) => `${x.factor}: PR ${x.prevalenceRatio!.toFixed(2)} (95% CI ${x.low!.toFixed(2)}–${x.high!.toFixed(2)}), ~${(x.paf ?? 0).toFixed(0)}% of unclean faces attributable`).join("; ") + ".",
    implication: "Target F&E interventions (face-washing, latrines, water access) at these exposures; they are associations, not proven causes." });
  if (!a.lgas.some((l) => l.lastTf)) out.push({ id: "no-surveys", tone: "info", title: "No measured TF in scope", lgas: [],
    finding: "Every LGA in the current selection is assessed from supervision data and modelled estimates only.",
    implication: "Threshold-based conclusions become definitive only once baseline, impact or surveillance TF/TT results are recorded." });
  return out;
}
