/**
 * Joint prevalence-ratio / population-attributable-fraction scenarios for
 * unclean faces in children 1–9 years.
 *
 * Single-factor PRs come from the pooled checklist analysis. A multiplicative,
 * no-interaction model combines the selected PRs; the observed joint exposure
 * patterns in the checklist supply their weights. PAFs are therefore not added:
 * households with several exposures are counted once in the joint scenario.
 *
 * The intervention counterfactual removes every selected exposure in the stated
 * share of exposed households. This is an attributable-fraction scenario, not a
 * causal effect estimate or a forecast of TF/TT prevalence.
 */
import type { Association, RiskHousehold } from "./trachomaAnalysis";

export const JOINT_RISK_DRAWS = 800;

export interface JointRiskResult {
  selected: Association[];
  reach: number;
  households: number;
  children: number;
  baselinePct: number;
  projectedPct: number;
  preventedPctPoints: number;
  preventedPer1000: number;
  combinedPr: number;
  combinedPrLow: number;
  combinedPrHigh: number;
  jointPaf: number;
  jointPafLow: number;
  jointPafHigh: number;
  independentPaf: number;
  singlePafSum: number;
  overlapHouseholds: number;
  overlapPct: number;
  exposurePatterns: number;
  draws: number;
}

const clamp = (v: number, low = 0, high = 100) => Math.min(high, Math.max(low, v));

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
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

function normal(u: () => number): number {
  return Math.sqrt(-2 * Math.log(Math.max(u(), 1e-12))) * Math.cos(2 * Math.PI * u());
}

function quantile(sorted: number[], q: number): number {
  const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (p - lo);
}

export function usableJointRiskFactors(associations: Association[]): Association[] {
  return associations.filter((a) => a.prevalenceRatio != null && a.prevalenceRatio > 1 && a.low != null && a.high != null && a.low > 0 && a.high >= a.low && a.paf != null);
}

/**
 * Simulate selected risk factors addressed together. `reach` is the percentage
 * of exposed households in which the whole selected package is effective.
 */
export function simulateJointRisk(
  associations: Association[],
  riskHouseholds: RiskHousehold[],
  selectedIds: string[],
  reach = 100,
  draws = JOINT_RISK_DRAWS,
): JointRiskResult | null {
  const byId = new Map(usableJointRiskFactors(associations).map((a) => [a.id, a]));
  const selected = selectedIds.map((id) => byId.get(id)).filter((a): a is Association => !!a);
  if (!selected.length) return null;
  const selectionMask = selected.reduce((mask, a) => mask | a.bit, 0);
  const reachFraction = clamp(reach) / 100;

  // Aggregate observed exposure combinations after requiring an answer for every
  // selected factor. Child weights match the child-level PR denominator.
  const patterns = new Map<number, { children: number; unclean: number; households: number }>();
  let households = 0, children = 0, unclean = 0, overlapHouseholds = 0;
  for (const h of riskHouseholds) {
    if (h.children <= 0 || (h.knownMask & selectionMask) !== selectionMask) continue;
    const mask = h.mask & selectionMask;
    const p = patterns.get(mask) ?? { children: 0, unclean: 0, households: 0 };
    p.children += h.children;
    p.unclean += Math.min(h.children, Math.max(0, h.unclean));
    p.households++;
    patterns.set(mask, p);
    households++;
    children += h.children;
    unclean += Math.min(h.children, Math.max(0, h.unclean));
    const exposureCount = selected.reduce((count, a) => count + ((mask & a.bit) ? 1 : 0), 0);
    if (exposureCount > 1) overlapHouseholds++;
  }
  if (!children || !patterns.size) return null;

  const weighted = [...patterns.entries()].map(([mask, p]) => ({ mask, weight: p.children / children }));
  const scenario = (prs: number[]) => {
    let before = 0, after = 0;
    for (const p of weighted) {
      let relative = 1;
      for (let i = 0; i < selected.length; i++) if (p.mask & selected[i]!.bit) relative *= prs[i]!;
      before += p.weight * relative;
      after += p.weight * ((1 - reachFraction) * relative + reachFraction);
    }
    return before > 0 ? clamp((1 - after / before) * 100) : 0;
  };

  const pointPrs = selected.map((a) => a.prevalenceRatio!);
  const jointPaf = scenario(pointPrs);
  const combinedPr = pointPrs.reduce((product, pr) => product * pr, 1);
  const baselinePct = (unclean / children) * 100;
  const projectedPct = baselinePct * (1 - jointPaf / 100);
  const preventedPctPoints = baselinePct - projectedPct;

  // Lognormal draws propagate the reported single-factor PR intervals. The
  // exposure patterns and observed baseline prevalence remain fixed. Because
  // the crude PRs share data, this is an uncertainty simulation, not a formal
  // adjusted confidence interval for a causal joint effect.
  const signature = JSON.stringify({
    ids: selected.map((a) => a.id),
    pr: pointPrs,
    ci: selected.map((a) => [a.low, a.high]),
    reach: reachFraction,
    patterns: [...patterns.entries()],
  });
  const u = generator(seedOf(signature));
  const prDraws: number[] = [], pafDraws: number[] = [];
  const drawCount = Math.max(40, Math.round(draws));
  for (let d = 0; d < drawCount; d++) {
    const prs = selected.map((a) => {
      const logPr = Math.log(a.prevalenceRatio!);
      const se = Math.max(0, (Math.log(a.high!) - Math.log(a.low!)) / 3.92);
      return Math.exp(logPr + se * normal(u));
    });
    prDraws.push(prs.reduce((product, pr) => product * pr, 1));
    pafDraws.push(scenario(prs));
  }
  prDraws.sort((a, b) => a - b);
  pafDraws.sort((a, b) => a - b);

  const independentPaf = (1 - selected.reduce((remaining, a) => remaining * (1 - clamp(a.paf!) / 100), 1)) * 100 * reachFraction;
  return {
    selected,
    reach: reachFraction * 100,
    households,
    children,
    baselinePct,
    projectedPct,
    preventedPctPoints,
    preventedPer1000: preventedPctPoints * 10,
    combinedPr,
    combinedPrLow: quantile(prDraws, 0.025),
    combinedPrHigh: quantile(prDraws, 0.975),
    jointPaf,
    jointPafLow: quantile(pafDraws, 0.025),
    jointPafHigh: quantile(pafDraws, 0.975),
    independentPaf: clamp(independentPaf),
    singlePafSum: selected.reduce((sum, a) => sum + (a.paf ?? 0), 0) * reachFraction,
    overlapHouseholds,
    overlapPct: (overlapHouseholds / households) * 100,
    exposurePatterns: patterns.size,
    draws: drawCount,
  };
}
