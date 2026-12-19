import { describe, expect, it } from "vitest";
import type { Association, RiskHousehold } from "./trachomaAnalysis";
import { simulateJointRisk, usableJointRiskFactors } from "./trachomaJointRisk";

const factor = (id: string, bit: number, pr: number, paf: number): Association => ({
  id, bit, factor: id, exposedPct: 50, prevalenceRatio: pr, low: pr * 0.8, high: pr * 1.2, paf, households: 100,
});
const household = (mask: number, knownMask = 3, children = 100, unclean = 20): RiskHousehold => ({ mask, knownMask, children, unclean });
const factors = [factor("Water", 1, 2, 40), factor("Sanitation", 2, 3, 50)];

describe("joint PR and PAF simulation", () => {
  it("multiplies PRs and uses observed exposure combinations for PAF", () => {
    // None, water only, sanitation only and both each contribute one quarter.
    const rows = [household(0), household(1), household(2), household(3)];
    const result = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 100, 100)!;
    // Mean relative prevalence = (1 + 2 + 3 + 6) / 4 = 3; after removal = 1.
    expect(result.combinedPr).toBe(6);
    expect(result.jointPaf).toBeCloseTo(100 * (1 - 1 / 3), 8);
    expect(result.baselinePct).toBe(20);
    expect(result.projectedPct).toBeCloseTo(20 / 3, 8);
    expect(result.preventedPer1000).toBeCloseTo(1000 * (20 - 20 / 3) / 100, 8);
    expect(result.overlapPct).toBe(25);
    expect(result.exposurePatterns).toBe(4);
    expect(result.jointPaf).not.toBeCloseTo(result.singlePafSum);
    expect(result.combinedPrLow).toBeLessThan(result.combinedPr);
    expect(result.combinedPrHigh).toBeGreaterThan(result.combinedPr);
  });

  it("scales the package by intervention reach without changing combined PR", () => {
    const rows = [household(0), household(1), household(2), household(3)];
    const full = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 100, 100)!;
    const half = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 50, 100)!;
    expect(half.jointPaf).toBeCloseTo(full.jointPaf / 2, 8);
    expect(half.combinedPr).toBe(full.combinedPr);
    expect(half.projectedPct).toBeGreaterThan(full.projectedPct);
  });

  it("does not add overlapping single-factor PAFs", () => {
    // The two exposures always occur together: both are present in half of households.
    const identical = [factor("Water", 1, 2, 50), factor("Sanitation", 2, 2, 50)];
    const rows = [household(0), household(0), household(3), household(3)];
    const result = simulateJointRisk(identical, rows, ["Water", "Sanitation"], 100, 100)!;
    // Baseline relative prevalence = (1 + 4) / 2 = 2.5, hence PAF = 60%, not 100%.
    expect(result.combinedPr).toBe(4);
    expect(result.jointPaf).toBeCloseTo(60, 8);
    expect(result.singlePafSum).toBe(100);
    expect(result.overlapPct).toBe(50);
  });

  it("uses only households with answers for every selected exposure", () => {
    const rows = [household(0), household(1), household(2, 1, 1000, 500), household(3)];
    const result = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 100, 100)!;
    expect(result.households).toBe(3);
    expect(result.children).toBe(300);
    expect(result.baselinePct).toBe(20);
  });

  it("is reproducible and omits unusable associations", () => {
    const rows = [household(0), household(1), household(2), household(3)];
    const a = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 75, 100)!;
    const b = simulateJointRisk(factors, rows, ["Water", "Sanitation"], 75, 100)!;
    expect(a.jointPafLow).toBe(b.jointPafLow);
    expect(a.jointPafHigh).toBe(b.jointPafHigh);
    expect(usableJointRiskFactors([...factors, factor("Protective", 4, 0.8, 0)])).toHaveLength(2);
    expect(simulateJointRisk(factors, rows, ["Missing"])).toBeNull();
  });
});
