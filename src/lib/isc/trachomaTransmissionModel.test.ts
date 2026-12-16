import { describe, expect, it } from "vitest";
import { analyseTrachoma } from "./trachomaAnalysis";
import { calibrate, runTransmissionModel, simulate, tfOf, transmissionModifier, targetConditions, treat } from "./trachomaTransmissionModel";

const resolve = (_f: string, v: unknown) => String(v ?? "");
const household = (lga: string, o: Record<string, unknown> = {}): Record<string, unknown> => ({
  MDA_Campaign_Type: "trachoma", State: "Yobe", LGA: lga, swallow: "Swallowed", Were_you_OFFERED_the_medicine_s: "Offered",
  fc_n: 2, fc_clean_face: 1, fc_face_known: 2, fc_flies_yes: 1, fc_flies_no: 1,
  What_type_of_Laterin_our_school_household: "Bush", What_water_source_i_your_class_household: "Borehole", ...o,
});
const lgaWith = (tf: number | null, rows = [household("Machina"), household("Machina"), household("Machina", { swallow: "Did not swallow" })]) =>
  analyseTrachoma(rows, tf == null ? [] : [{ state: "Yobe", lga: "Machina", survey_year: 2025, survey_type: "impact", tf_prevalence: tf, tt_prevalence: null }], resolve, 2026).lgas[0];

describe("trachoma transmission model", () => {
  it("calibrates an equilibrium that reproduces the surveyed TF and stays there untreated", () => {
    const c = calibrate(12);
    expect(tfOf(c.state)).toBeCloseTo(12, 6);
    expect(c.state.s + c.state.i + c.state.a + c.state.d).toBeCloseTo(1, 9);
    expect(c.r0).toBeGreaterThan(1);
    const pts = simulate({ start: c.state, beta: c.beta, weeks: 156, roundWeeks: [], coverage: 0, efficacy: 0.85 });
    expect(pts[pts.length - 1].tf).toBeCloseTo(12, 3);
  });

  it("conserves the population through treatment and integration", () => {
    const c = calibrate(20);
    const t = treat(c.state, 0.8, 0.85);
    expect(t.s + t.i + t.a + t.d).toBeCloseTo(1, 9);
    expect(t.i).toBeCloseTo(c.state.i * (1 - 0.68), 9);
    for (const p of simulate({ start: c.state, beta: c.beta, weeks: 104, roundWeeks: [0, 52], coverage: 0.8, efficacy: 0.85 })) expect(p.s + p.i + p.a + p.d).toBeCloseTo(1, 6);
  });

  it("lowers TF with treatment, more so at higher uptake", () => {
    const c = calibrate(15);
    const end = (coverage: number) => simulate({ start: c.state, beta: c.beta, weeks: 130, roundWeeks: [0, 52, 104], coverage, efficacy: 0.85 }).find((p) => p.week === 130)!.tf;
    expect(end(0.6)).toBeLessThan(15);
    expect(end(0.9)).toBeLessThan(end(0.6));
  });

  it("derives transmission from face, flies and water observations", () => {
    const now = { cleanFace: 50, flies: 40, openDefecation: 30, unimprovedWater: 30 };
    const m = transmissionModifier(now);
    expect(m.face).toBeCloseTo(0.5 * 2.3 + 0.5, 9);
    expect(m.environment).toBeCloseTo(1 + 0.35 * 0.4 + 0.15 * 0.3, 9);
    expect(transmissionModifier(targetConditions(now)).total).toBeLessThan(m.total);
    // Already at target: nothing changes; no observations: neutral.
    expect(targetConditions({ cleanFace: 95, flies: 2, openDefecation: 1, unimprovedWater: 0 }).cleanFace).toBe(95);
    expect(transmissionModifier({ cleanFace: null, flies: null, openDefecation: null, unimprovedWater: null }).total).toBe(1);
  });

  it("runs the three scenarios from an LGA's checklist findings", () => {
    const r = runTransmissionModel(lgaWith(12));
    expect(r.inputs.tfBasis).toBe("measured");
    expect(r.inputs.coverage).toBeCloseTo(66.7, 0);
    expect(r.rounds).toBe(3);
    const [none, observed, target] = r.scenarios;
    expect(none.tfAtImpact).toBeCloseTo(12, 2);
    expect(observed.tfAtImpact).toBeLessThan(none.tfAtImpact);
    expect(target.tfAtImpact).toBeLessThan(observed.tfAtImpact);
    expect(r.band.every((b) => b.low <= b.high + 1e-9)).toBe(true);
    if (r.requiredCoverage != null) expect(r.requiredCoverage).toBeGreaterThanOrEqual(0);
  });

  it("still runs without a TF survey or uptake data, and labels the basis", () => {
    const modelled = runTransmissionModel(lgaWith(null));
    expect(modelled.inputs.tfBasis).toBe("modelled");
    const bare = runTransmissionModel(lgaWith(null, [{ MDA_Campaign_Type: "trachoma", State: "Yobe", LGA: "Machina" }]));
    expect(bare.inputs.tfBasis).toBe("prior");
    expect(bare.inputs.coverageBasis).toBe("target");
    expect(bare.betaRatioTarget).toBe(1);
    expect(bare.scenarios[1].points.length).toBeGreaterThan(10);
  });

  it("needs no uptake where TF is already below the threshold", () => {
    expect(runTransmissionModel(lgaWith(2)).requiredCoverage).toBe(0);
  });
});
