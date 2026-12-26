import { describe, expect, it } from "vitest";
import { analyseTrachoma, type LgaFindings, type TrachomaSurvey } from "./trachomaAnalysis";
import { HISTORY, MODEL, calibrate, fitHistory, runTransmissionModel, tfHistory } from "./trachomaTransmissionModel";
import { calibrateToSurveys, fittedCurve } from "./trachomaCalibration";

const sv = (lga: string, year: number, tf: number | null, type = "impact", rounds: number | null = null): TrachomaSurvey => ({ state: "Yobe", lga, survey_year: year, survey_type: type, tf_prevalence: tf, tt_prevalence: null, mda_rounds_since: rounds });
const area = (lga: string, surveys: TrachomaSurvey[]) => ({ key: `yobe|${lga}`, state: "Yobe", lga, surveys }) as unknown as LgaFindings;

describe("fitting the model to an LGA's recorded TF surveys", () => {
  it("meets every survey, whether TF fell or rose", () => {
    const fit = fitHistory([sv("Bursari", 2017, 17.87), sv("Bursari", 2021, 5.19), sv("Bursari", 2023, 9.48), sv("Bursari", 2025, 3.12)]);
    expect(fit.intervals).toHaveLength(3);
    expect(fit.reproduced).toBe(3);
    fit.intervals.forEach((iv) => expect(Math.abs(iv.difference)).toBeLessThanOrEqual(HISTORY.tolerance));
    // A rise needs self-sustaining transmission; the falls either side do not.
    expect(fit.intervals[1]!.r0).toBeGreaterThan(1);
    expect(fit.intervals[1]!.r0).toBeGreaterThan(fit.intervals[0]!.r0);
    expect(fit.intervals[2]!.r0).toBeLessThan(fit.intervals[1]!.r0);
    expect(fit.constant).not.toBeNull();
    expect(fit.constant!.rmse).toBeGreaterThan(fit.maxAbsDifference);
  });

  it("applies treatment only where it is known and never fills an unknown count", () => {
    const unknown = fitHistory([sv("A", 2017, 12), sv("A", 2020, 6)]).intervals[0];
    const recorded = fitHistory([sv("A", 2017, 12), sv("A", 2020, 6, "impact", 3)]).intervals[0];
    const none = fitHistory([sv("A", 2017, 12), sv("A", 2020, 6, "impact", 0)]).intervals[0];
    const surveillance = fitHistory([sv("A", 2017, 4), sv("A", 2019, 3.5, "surveillance")]).intervals[0];
    expect(unknown).toMatchObject({ treatment: "unknown", rounds: 0, roundWeeks: [] });
    expect(recorded!.treatment).toBe("recorded");
    expect(recorded!.roundWeeks).toHaveLength(3);
    expect(none).toMatchObject({ treatment: "recorded", rounds: 0 });
    expect(surveillance).toMatchObject({ treatment: "surveillance", rounds: 0 });
    // The same fall with three recorded rounds implies stronger underlying transmission than with none.
    expect(recorded!.beta).toBeGreaterThan(unknown!.beta);
    expect(none!.beta).toBeCloseTo(unknown!.beta, 6);
  });

  it("reports a survey the model cannot reach instead of forcing agreement", () => {
    const fall = fitHistory([sv("A", 2020, 30), sv("A", 2021, 0.5)]).intervals[0];
    expect(fall!.reproduced).toBe(false);
    expect(fall!.bound).toBe("floor");
    expect(fall!.beta).toBe(0);
    expect(fall!.modelTf).toBeGreaterThan(0.5);
    const low = fitHistory([sv("Fune", 2017, 6), sv("Fune", 2022, 0.04)]).intervals[0];
    expect(low!.modelTf).toBeGreaterThanOrEqual(MODEL.tfFloor - HISTORY.tolerance);
  });

  it("uses one TF survey per year, ignores surveys without TF and needs two to fit", () => {
    expect(tfHistory([sv("A", 2021, null), sv("A", 2019, 8), sv("A", 2017, 12)]).map((s) => s.survey_year)).toEqual([2017, 2019]);
    expect(fitHistory([sv("A", 2017, 12)]).intervals).toHaveLength(0);
    expect(fitHistory([sv("A", 2017, 12), sv("A", 2019, null)]).intervals).toHaveLength(0);
    expect(fitHistory([sv("A", 2017, 12), sv("A", 2019, 8)]).constant).toBeNull();
  });

  it("refits when the record changes and not otherwise", () => {
    const record = [sv("A", 2017, 12), sv("A", 2020, 6)];
    const first = fitHistory(record);
    expect(fitHistory(record.map((s) => ({ ...s })))).toBe(first);
    const corrected = fitHistory([record[0]!, { ...record[1]!, tf_prevalence: 9 }]);
    expect(corrected).not.toBe(first);
    expect(corrected.intervals[0]!.beta).toBeGreaterThan(first.intervals[0]!.beta);
    expect(fitHistory([record[0]!, { ...record[1]!, mda_rounds_since: 2 }]).intervals[0]!.treatment).toBe("recorded");
  });
});

describe("calibration summary across LGAs", () => {
  const lgas = [
    area("Yunusari", [sv("Yunusari", 2017, 25.79), sv("Yunusari", 2024, 8.56), sv("Yunusari", 2026, 16.55)]),
    area("Bade", [sv("Bade", 2017, 10.84), sv("Bade", 2021, 4.1), sv("Bade", 2023, 3.41, "surveillance")]),
    area("Gujba", [sv("Gujba", 2017, 10.06), sv("Gujba", 2020, 4, "impact", 2)]),
    area("Yusufari", [sv("Yusufari", 2022, 10.55)]),
    area("Nangere", []),
  ];

  it("calibrates every LGA with two or more TF surveys and counts the rest", () => {
    const c = calibrateToSurveys(lgas);
    expect(c.lgas.map((l) => l.lga)).toEqual(["Yunusari", "Bade", "Gujba"]);
    expect(c).toMatchObject({ intervals: 5, reproduced: 5, oneSurvey: 1, noSurvey: 1, constantLgas: 2 });
    expect(c.treatment).toEqual({ recorded: 1, surveillance: 1, unknown: 3 });
    expect(c.maxAbsDifference).toBeLessThanOrEqual(HISTORY.tolerance);
    expect(c.constantRmse!).toBeGreaterThan(c.maxAbsDifference);
    // A higher level is carried forward where TF rose, and where it fell only as far as it did despite recorded rounds.
    expect(c.carried.map((l) => l.lga)).toEqual(["Yunusari", "Gujba"]);
    expect(c.lgas.find((l) => l.lga === "Bade")!.carried).toBe(false);
    expect(c.rows.filter((r) => r.latest)).toHaveLength(3);
    expect(calibrateToSurveys(lgas)).toBe(c);
  });

  it("includes a new LGA as soon as its second survey is recorded", () => {
    const later = lgas.map((l) => l.lga === "Yusufari" ? area("Yusufari", [...l.surveys, sv("Yusufari", 2026, 7.2)]) : l);
    const c = calibrateToSurveys(later);
    expect(c.lgas.map((l) => l.lga)).toContain("Yusufari");
    expect(c).toMatchObject({ intervals: 6, oneSurvey: 0 });
  });

  it("draws a curve that starts and ends on the surveys", () => {
    const fit = fitHistory(lgas[0]!.surveys);
    const curve = fittedCurve(fit);
    expect(curve.segments).toHaveLength(2);
    curve.segments.forEach((s) => {
      expect(s.points[0]!.year).toBe(s.interval.from.survey_year);
      expect(s.points[0]!.tf).toBeCloseTo(s.interval.from.tf_prevalence!, 1);
      expect(s.points[s.points.length - 1]!.tf).toBeCloseTo(s.interval.to.tf_prevalence!, 1);
    });
    expect(curve.constant![0]!.year).toBe(2017);
    expect(curve.constant![curve.constant!.length - 1]!.year).toBeCloseTo(2026, 5);
  });
});

describe("effect of the calibration on the projection", () => {
  const resolve = (_f: string, v: unknown) => String(v ?? "");
  const rows = (lga: string) => Array.from({ length: 30 }, (_, k) => ({ MDA_Campaign_Type: "trachoma", State: "Yobe", LGA: lga, swallow: "Swallowed", _id: `${lga}-${k}`, _parent_id: `${lga}-v` }));
  const run = (surveys: TrachomaSurvey[]) => {
    const a = analyseTrachoma(rows(surveys[0]!.lga), surveys, resolve, 2026);
    return runTransmissionModel(a.lgas.find((l) => l.lga === surveys[0]!.lga)!);
  };

  it("carries the fitted level forward where TF rose, and leaves the projection unchanged where it fell", () => {
    const rose = run([sv("Machina", 2022, 7.21), sv("Machina", 2025, 13.89)]);
    expect(rose.history.carried).toBe(true);
    expect(rose.calibration.beta).toBeGreaterThan(calibrate(13.89).beta);
    expect(rose.history.lift).toBeGreaterThan(1);
    expect(rose.calibration.setPointTf).toBeGreaterThan(13.89);

    const fell = run([sv("Bade", 2017, 10.84), sv("Bade", 2021, 4.1)]);
    expect(fell.history.carried).toBe(false);
    expect(fell.calibration.beta).toBeCloseTo(calibrate(4.1).beta, 10);
    expect(fell.history.lift).toBe(1);

    const single = run([sv("Yusufari", 2022, 10.55)]);
    expect(single.history.carried).toBe(false);
    expect(single.calibration.beta).toBeCloseTo(calibrate(10.55).beta, 10);

    const worse = rose.scenarios.find((s) => s.id === "observed")!.tfAtImpact;
    const without = run([sv("Machina", 2025, 13.89)]).scenarios.find((s) => s.id === "observed")!.tfAtImpact;
    expect(worse).toBeGreaterThan(without);
  });
});
