// Design-based coverage estimation + CIs and two-proportion z-test vs Microplanning.

export interface SegmentTally {
  label?: string | undefined;
  est_hh: number;            // GIS estimated households
  reported_total_hh: number; // User reported total households in segment
  sampled: number;           // HHs interviewed (in 3D mapping)
  treated_hh: number;        // HHs where treatment took place
  eligible_persons: number;  // Total eligible persons in sampled HHs
  treated_persons: number;   // Total treated persons in sampled HHs
}


export interface CoverageEstimate {
  inferredCoveragePct: number;  // 0-100
  pHat: number;                 // 0-1
  seWeighted: number;           // standard error
  ci95: [number, number];       // pct
  ci99: [number, number];       // pct
  designEffect: number;
  precisionPct: number;         // half-width of 95% CI in pct points
  totalSampled: number;
  totalTreated: number;
  totalEstHH: number;
  // New Metrics
  therapeuticCoveragePct: number;
  geographicCoveragePct: number;
  totalEligiblePersons: number;
  totalTreatedPersons: number;
  totalReportedHH: number;
  totalTreatedHH: number;
}


// Weighted (design-based) estimator with finite population correction
export function computeCoverage(segments: SegmentTally[]): CoverageEstimate {
  const sampled = segments.filter((s) => s.sampled > 0);
  const totalEstHH = segments.reduce((a, s) => a + s.est_hh, 0);
  const totalReportedHH = segments.reduce((a, s) => a + s.reported_total_hh, 0);
  const totalSampled = sampled.reduce((a, s) => a + s.sampled, 0);
  const totalTreatedHH = sampled.reduce((a, s) => a + s.treated_hh, 0);
  const totalEligiblePersons = sampled.reduce((a, s) => a + s.eligible_persons, 0);
  const totalTreatedPersons = sampled.reduce((a, s) => a + s.treated_persons, 0);

  if (totalSampled === 0 || totalEstHH === 0) {
    return {
      inferredCoveragePct: 0, pHat: 0, seWeighted: 0,
      ci95: [0, 0], ci99: [0, 0], designEffect: 1, precisionPct: 0,
      totalSampled, totalTreated: totalTreatedHH, totalEstHH,
      therapeuticCoveragePct: 0, geographicCoveragePct: 0,
      totalEligiblePersons: 0, totalTreatedPersons: 0,
      totalReportedHH, totalTreatedHH,
    };
  }


  // Weights = N_h / n_h (stratum-level inverse selection probability)
  let num = 0;
  let varSum = 0;
  for (const s of sampled) {
    if (s.sampled === 0) continue;
    const w = s.est_hh / s.sampled;
    const p_h = s.treated_hh / s.sampled;
    num += w * s.treated_hh;

    // stratum variance contribution: N_h^2 * (1 - n_h/N_h) * p(1-p)/(n_h-1)
    if (s.sampled > 1) {
      const fpc = s.est_hh > 0 ? Math.max(0, 1 - s.sampled / s.est_hh) : 1;
      varSum += s.est_hh * s.est_hh * fpc * (p_h * (1 - p_h)) / (s.sampled - 1);
    }
  }
  const totalUniverseSampledStrata = sampled.reduce((a, s) => a + s.est_hh, 0) || 1;
  const pHatHH = num / totalUniverseSampledStrata;
  const seWeighted = Math.sqrt(varSum) / totalUniverseSampledStrata;

  // ---------------------------------------------------------------------------
  // Design-based PERSON coverage — the WHO survey-coverage definition.
  // A binary household "treated" flag defaults to "treated" in the field form, so
  // the household-level estimator structurally trends to 100% (every visited
  // household is flagged treated). The statistically correct surveyed coverage
  // is the proportion of *eligible persons* actually treated, design-weighted by
  // the GIS household universe of each segment. This genuinely varies with the
  // data and is what we surface as "Inferred Coverage".
  // pHat = Σ_h (w_h · treated_persons_h) / Σ_h (w_h · eligible_persons_h),
  // with stratum weight w_h = N_h / n_h (inverse selection probability).
  let pNum = 0;
  let pDen = 0;
  for (const s of sampled) {
    if (s.sampled === 0) continue;
    const w = s.est_hh / s.sampled;
    pNum += w * s.treated_persons;
    pDen += w * s.eligible_persons;
  }
  const hasPersons = totalEligiblePersons > 0 && pDen > 0;
  const pHatPerson = hasPersons ? Math.min(1, Math.max(0, pNum / pDen)) : pHatHH;

  // Headline inferred coverage = person-based when person data exist, else the
  // household-based design estimate.
  const pHat = hasPersons ? pHatPerson : pHatHH;

  // Simple random sample variance for design effect comparison (household frame)
  const srsVar = (pHatHH * (1 - pHatHH)) / totalSampled;
  const rawDesignEffect = srsVar > 0 ? (seWeighted * seWeighted) / srsVar : 0;

  // The design-based SE collapses to ~0 whenever the sampled strata are fully
  // enumerated (n_h == N_h). That is not a real "zero uncertainty" result — it
  // just means the finite-population correction zeroed the variance. In that case
  // we fall back to a WHO-aligned design-effect-adjusted Wilson interval so the
  // confidence interval always reflects genuine sampling uncertainty.
  // WHO Box 1.1 recommends a cluster design effect (DEFF) of 2–4; use the
  // estimated DEFF when meaningful, otherwise default to 2.
  const designEffect = rawDesignEffect >= 1 && Number.isFinite(rawDesignEffect)
    ? Math.min(10, rawDesignEffect)
    : 2;

  // Effective sample for the headline interval: persons when person data exist
  // (each treated/eligible person is the unit of analysis), otherwise households.
  const baseN = hasPersons ? totalEligiblePersons : totalSampled;
  const nEff = Math.max(1, baseN / designEffect);

  // Wilson score interval on the coverage proportion, using the effective sample
  // size. Bounded to [0,1], never degenerate, and globally accepted small-sample
  // safe interval for proportions.
  const wilson = (p: number, n: number, z: number): [number, number] => {
    const denom = 1 + (z * z) / n;
    const center = (p + (z * z) / (2 * n)) / denom;
    const half = (z / denom) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
    return [Math.max(0, (center - half) * 100), Math.min(100, (center + half) * 100)];
  };

  const z95 = 1.96, z99 = 2.576;
  const ci95 = wilson(pHat, nEff, z95);
  const ci99 = wilson(pHat, nEff, z99);

  return {
    inferredCoveragePct: pHat * 100,
    pHat,
    seWeighted: seWeighted > 1e-9 ? seWeighted : Math.sqrt((pHat * (1 - pHat)) / nEff),
    ci95,
    ci99,
    designEffect: Number.isFinite(designEffect) ? designEffect : 1,
    precisionPct: (ci95[1] - ci95[0]) / 2,
    totalSampled,
    totalTreated: totalTreatedHH,
    totalEstHH,
    therapeuticCoveragePct: totalEligiblePersons > 0 ? (totalTreatedPersons / totalEligiblePersons) * 100 : 0,
    geographicCoveragePct: totalReportedHH > 0 ? (totalTreatedHH / totalReportedHH) * 100 : 0,
    totalEligiblePersons,
    totalTreatedPersons,
    totalReportedHH,
    totalTreatedHH,
  };
}


export interface ProportionCompare {
  pCES: number; pJRSM: number;
  diff: number; // pCES - pJRSM (pct points)
  z: number; pValue: number;
  ci95: [number, number]; ci99: [number, number]; // diff CI in pct
  cohenH: number;        // effect size, Cohen's h
  effectMagnitude: "negligible" | "small" | "medium" | "large";
  direction: "above" | "below" | "equal"; // CES vs Microplan
  agreement: "agree" | "minor_discrepancy" | "major_discrepancy";
}

// Cohen's h effect size for two proportions
export function cohensH(p1: number, p2: number): number {
  const phi = (p: number) => 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, p))));
  return phi(p1) - phi(p2);
}

export function classifyEffect(h: number): ProportionCompare["effectMagnitude"] {
  const a = Math.abs(h);
  if (a < 0.2) return "negligible";
  if (a < 0.5) return "small";
  if (a < 0.8) return "medium";
  return "large";
}

export function isSignificantAtAlpha(pValue: number, alpha: number): boolean {
  return pValue < (Number.isFinite(alpha) && alpha > 0 ? alpha : 0.05);
}

// Two-proportion z-test (treated/total) — pCES = treated_ces/sampled_ces, pJRSM = treated_reported/target
export function compareProportions(
  cesTreated: number, cesSampled: number,
  jrsmTreated: number, jrsmTarget: number,
): ProportionCompare | null {
  if (cesSampled <= 0 || jrsmTarget <= 0) return null;
  const p1 = cesTreated / cesSampled;
  const p2 = jrsmTreated / jrsmTarget;
  const pPool = (cesTreated + jrsmTreated) / (cesSampled + jrsmTarget);
  const se = Math.sqrt(pPool * (1 - pPool) * (1 / cesSampled + 1 / jrsmTarget));
  const z = se > 0 ? (p1 - p2) / se : 0;
  // two-sided p-value (normal approx)
  const pVal = 2 * (1 - normalCdf(Math.abs(z)));
  const seDiff = Math.sqrt((p1 * (1 - p1)) / cesSampled + (p2 * (1 - p2)) / jrsmTarget);
  const pValue = pVal;
  const z95 = 1.96, z99 = 2.576;
  const absDiff = Math.abs((p1 - p2) * 100);
  const agreement: ProportionCompare["agreement"] =
    pValue > 0.05 ? "agree" : absDiff < 10 ? "minor_discrepancy" : "major_discrepancy";
  const h = cohensH(p1, p2);
  return {
    pCES: p1 * 100, pJRSM: p2 * 100,
    diff: (p1 - p2) * 100, z, pValue,
    ci95: [(p1 - p2) * 100 - z95 * seDiff * 100, (p1 - p2) * 100 + z95 * seDiff * 100],
    ci99: [(p1 - p2) * 100 - z99 * seDiff * 100, (p1 - p2) * 100 + z99 * seDiff * 100],
    cohenH: h,
    effectMagnitude: classifyEffect(h),
    direction: p1 > p2 ? "above" : p1 < p2 ? "below" : "equal",
    agreement,
  };
}

// Two-proportion z-test (geographic coverage) — pCES = treated_hh/reported_hh, pMicro = treated_micro/reported_micro
export function compareGeographicCoverage(
  cesTreatedHH: number, cesReportedHH: number,
  microTreatedHH: number, microReportedHH: number,
): ProportionCompare | null {
  if (cesReportedHH <= 0 || microReportedHH <= 0) return null;
  const p1 = cesTreatedHH / cesReportedHH;
  const p2 = microTreatedHH / microReportedHH;
  const pPool = (cesTreatedHH + microTreatedHH) / (cesReportedHH + microReportedHH);
  const se = Math.sqrt(pPool * (1 - pPool) * (1 / cesReportedHH + 1 / microReportedHH));

  if (se === 0) {
    const diff = (p1 - p2) * 100;
    const h0 = cohensH(p1, p2);
    return {
      pCES: p1 * 100, pJRSM: p2 * 100, diff, z: 0, pValue: 1,
      ci95: [diff, diff], ci99: [diff, diff],
      cohenH: h0, effectMagnitude: classifyEffect(h0),
      direction: p1 > p2 ? "above" : p1 < p2 ? "below" : "equal",
      agreement: diff === 0 ? "agree" : "major_discrepancy"
    };
  }

  const z = (p1 - p2) / se;
  // Two-tailed p-value
  const pValue = 2 * (1 - normalCdf(Math.abs(z)));

  let agreement: ProportionCompare["agreement"] = "agree";
  const diff = (p1 - p2) * 100;
  if (Math.abs(diff) > 10 && pValue < 0.05) agreement = "major_discrepancy";
  else if (Math.abs(diff) > 5) agreement = "minor_discrepancy";

  const z95 = 1.96, z99 = 2.576;
  const h = cohensH(p1, p2);
  return {
    pCES: p1 * 100, pJRSM: p2 * 100,
    diff, z, pValue,
    ci95: [diff - z95 * se * 100, diff + z95 * se * 100],
    ci99: [diff - z99 * se * 100, diff + z99 * se * 100],
    cohenH: h,
    effectMagnitude: classifyEffect(h),
    direction: p1 > p2 ? "above" : p1 < p2 ? "below" : "equal",
    agreement,
  };
}


// ============================================================================
// One-sample test of an observed coverage proportion against a fixed benchmark
// (e.g. Household reach vs 100%, Therapeutic coverage vs 75%). Returns the
// Wilson 95% CI plus a significance verdict.
//  • For an interior benchmark (0<p0<1) we use the standard one-sample
//    proportion z-test with the null standard error sqrt(p0(1-p0)/n).
//  • For p0 = 1 (100%) the null SE is 0, so any observed shortfall is, by an
//    exact binomial argument, impossible under H0 ⇒ significantly below.
// ----------------------------------------------------------------------------
export interface BenchmarkTest {
  benchmarkPct: number;
  observedPct: number;
  n: number;
  successes: number;
  z: number;
  pValue: number;
  ci95: [number, number];
  significant: boolean;
  direction: "below" | "above" | "equal";
  /** true when the whole 95% CI sits below the benchmark — robustly below. */
  ciBelow: boolean;
  ciAbove: boolean;
  interpretation: string;
}

export function testAgainstBenchmark(
  successes: number,
  trials: number,
  benchmarkPct: number,
): BenchmarkTest | null {
  if (!Number.isFinite(trials) || trials <= 0) return null;
  const n = Math.round(trials);
  const x = Math.max(0, Math.min(n, Math.round(successes)));
  const p = x / n;
  const p0 = Math.min(1, Math.max(0, benchmarkPct / 100));

  // Wilson 95% CI on the observed proportion.
  const z95 = 1.96;
  const denom = 1 + (z95 * z95) / n;
  const center = (p + (z95 * z95) / (2 * n)) / denom;
  const half = (z95 / denom) * Math.sqrt((p * (1 - p)) / n + (z95 * z95) / (4 * n * n));
  const ciLow = Math.max(0, (center - half) * 100);
  const ciHigh = Math.min(100, (center + half) * 100);

  let z: number;
  let pValue: number;
  if (p0 >= 1) {
    // Exact: under H0 p=1 every unit is a success; any failure is impossible.
    z = x === n ? 0 : -Infinity;
    pValue = x === n ? 1 : 0;
  } else if (p0 <= 0) {
    z = x === 0 ? 0 : Infinity;
    pValue = x === 0 ? 1 : 0;
  } else {
    const se0 = Math.sqrt((p0 * (1 - p0)) / n);
    z = se0 > 0 ? (p - p0) / se0 : 0;
    pValue = 2 * (1 - normalCdf(Math.abs(z)));
  }

  const direction: BenchmarkTest["direction"] =
    p > p0 ? "above" : p < p0 ? "below" : "equal";
  const significant = pValue < 0.05;
  const ciBelow = ciHigh < benchmarkPct;
  const ciAbove = ciLow > benchmarkPct;

  let interpretation: string;
  if (direction === "equal") {
    interpretation = `Coverage is exactly at the ${benchmarkPct}% benchmark.`;
  } else if (ciBelow) {
    interpretation = `Coverage (${(p * 100).toFixed(1)}%) is statistically significantly BELOW the ${benchmarkPct}% benchmark — the entire 95% CI lies under it (${pValue < 0.001 ? "p < 0.001" : "p = " + pValue.toFixed(3)}).`;
  } else if (ciAbove) {
    interpretation = `Coverage (${(p * 100).toFixed(1)}%) is statistically significantly ABOVE the ${benchmarkPct}% benchmark (${pValue < 0.001 ? "p < 0.001" : "p = " + pValue.toFixed(3)}).`;
  } else if (significant) {
    interpretation = `Coverage (${(p * 100).toFixed(1)}%) differs from the ${benchmarkPct}% benchmark (${direction}, ${pValue < 0.001 ? "p < 0.001" : "p = " + pValue.toFixed(3)}), though the 95% CI still touches it.`;
  } else {
    interpretation = `Coverage (${(p * 100).toFixed(1)}%) is not statistically distinguishable from the ${benchmarkPct}% benchmark (p = ${pValue.toFixed(3)}).`;
  }

  return {
    benchmarkPct, observedPct: p * 100, n, successes: x,
    z, pValue, ci95: [ciLow, ciHigh], significant, direction, ciBelow, ciAbove, interpretation,
  };
}

function normalCdf(z: number): number {
  // Abramowitz-Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - p : p;
}


// ============================================================================
// WHO CES Field Manual — Box 1.1 Sample-size calculation
// n = DEFF * Z²(α/2) * p(1-p) / [δ² * (1-r)]
// ----------------------------------------------------------------------------
export interface SampleSizeParams {
  expectedCoverage?: number | undefined; // p, 0-1 (default 0.5)
  precision?: number | undefined;        // δ half-width of 95% CI, 0-1 (default 0.05)
  designEffect?: number | undefined;     // DEFF (default 4)
  alpha?: number | undefined;            // significance (default 0.05 -> Z=1.96)
  nonResponseRate?: number | undefined;  // r, 0-1 (default 0.10)
}

export function calculateSampleSize(params: SampleSizeParams = {}): number {
  const p = params.expectedCoverage ?? 0.5;
  const delta = params.precision ?? 0.05;
  const deff = params.designEffect ?? 4;
  const r = params.nonResponseRate ?? 0.10;
  const z = (params.alpha ?? 0.05) <= 0.01 ? 2.576 : 1.96;
  if (delta <= 0 || r >= 1) return 0;
  const n = (deff * z * z * p * (1 - p)) / (delta * delta * (1 - r));
  return Math.ceil(n);
}

// ============================================================================
// WHO CES Field Manual — Table 1.4 Interpreting & following up coverage results
// Compares surveyed coverage (with its lower 95% CI) against the target
// threshold, and surveyed vs reported (programme reach) coverage.
// ----------------------------------------------------------------------------
export type CoverageVerdict =
  | "below_target"
  | "above_target"
  | "near_target";

export interface CoverageInterpretation {
  verdict: CoverageVerdict;
  reportingVerdict: "over_reporting" | "under_reporting" | "validated" | "no_reported";
  headline: string;
  findings: string[];
  correctiveActions: string[];
}

export function interpretCoverage(args: {
  surveyedPct: number;        // surveyed/inferred coverage %
  lower95Pct: number;         // lower bound of 95% CI %
  targetThresholdPct: number; // target coverage threshold % (e.g. 65, 75, 80)
  reportedPct?: number | null | undefined;// programme-reported coverage %
}): CoverageInterpretation {
  const { surveyedPct, lower95Pct, targetThresholdPct, reportedPct } = args;
  const findings: string[] = [];
  const correctiveActions: string[] = [];

  // 1. Surveyed vs target threshold (use lower 95% CI for an objective test)
  let verdict: CoverageVerdict;
  if (lower95Pct >= targetThresholdPct) {
    verdict = "above_target";
    findings.push(`Lower 95% CI (${lower95Pct.toFixed(1)}%) is at or above the target threshold (${targetThresholdPct}%) — the MDA was successful.`);
    correctiveActions.push("Congratulate the teams and sustain programme momentum for next year.");
  } else if (surveyedPct < targetThresholdPct) {
    verdict = "below_target";
    findings.push(`Surveyed coverage (${surveyedPct.toFixed(1)}%) is below the target threshold (${targetThresholdPct}%) — the MDA needs improvement.`);
    correctiveActions.push("Check coverage in sub-populations (e.g. adult males, out-of-school children) to find who is being missed.");
    correctiveActions.push("Investigate reasons the eligible population was not offered or did not swallow the medicine.");
    correctiveActions.push("Strengthen social mobilisation, drug-distributor training/supervision, and consider mop-up during the next round.");
  } else {
    verdict = "near_target";
    findings.push(`Surveyed coverage (${surveyedPct.toFixed(1)}%) exceeds the threshold but the lower 95% CI (${lower95Pct.toFixed(1)}%) does not — result is inconclusive.`);
    correctiveActions.push("Increase the sample or repeat the survey to confirm whether the threshold was truly exceeded.");
  }

  // 2. Surveyed vs reported coverage (programme reach / data quality)
  let reportingVerdict: CoverageInterpretation["reportingVerdict"] = "no_reported";
  if (reportedPct != null && reportedPct > 0) {
    const diff = reportedPct - surveyedPct;
    if (reportedPct > surveyedPct && (reportedPct < lower95Pct || diff > 10)) {
      reportingVerdict = "over_reporting";
      findings.push(`Reported coverage (${reportedPct.toFixed(1)}%) is higher than surveyed coverage — routine reporting is likely overestimating true coverage.`);
      correctiveActions.push("Conduct a Data Quality Self-Assessment (DQA); review denominators/population estimates and tally-sheet accuracy.");
    } else if (reportedPct < surveyedPct && (reportedPct < lower95Pct || diff < -10)) {
      reportingVerdict = "under_reporting";
      findings.push(`Reported coverage (${reportedPct.toFixed(1)}%) is lower than surveyed coverage — data are likely not being correctly aggregated/reported.`);
      correctiveActions.push("Conduct a DQA to diagnose where aggregation/reporting is breaking down.");
    } else {
      reportingVerdict = "validated";
      findings.push(`Reported coverage (${reportedPct.toFixed(1)}%) falls within the 95% CI of surveyed coverage — the reporting system is validated.`);
      correctiveActions.push("Continue using the current reporting system with increased confidence.");
    }
  }

  const headline =
    verdict === "above_target" ? "Coverage target met"
    : verdict === "below_target" ? "Coverage below target — action required"
    : "Coverage inconclusive — confirm";

  return { verdict, reportingVerdict, headline, findings, correctiveActions };
}
