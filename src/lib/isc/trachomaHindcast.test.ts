import { describe, expect, it } from "vitest";
import type { LgaFindings, TrachomaSurvey } from "./trachomaAnalysis";
import { HINDCAST, gradeOf, replay, roundSchedule, runHindcast, type Score } from "./trachomaHindcast";

const sv = (year: number, tf: number | null, tt: number | null = null, type = "impact", rounds: number | null = null): TrachomaSurvey => ({ state: "Yobe", lga: "X", survey_year: year, survey_type: type, tf_prevalence: tf, tt_prevalence: tt, mda_rounds_since: rounds });
const area = (lga: string, surveys: TrachomaSurvey[]) => ({ key: `yobe|${lga}`, state: "Yobe", lga, surveys }) as unknown as LgaFindings;

describe("backward check of the trachoma model", () => {
  it("places rounds yearly with the last one six months before the later survey", () => {
    expect(roundSchedule(156, 0)).toEqual([]);
    expect(roundSchedule(156, 3)).toEqual([26, 78, 130]);
    expect(roundSchedule(104, 4)).toHaveLength(4);
    expect(Math.max(...roundSchedule(104, 4))).toBe(78);
  });

  it("never scores an interval whose rounds are unknown, and reports the range instead", () => {
    const h = runHindcast([area("A", [sv(2017, 20), sv(2022, 6)])]);
    const iv = h.intervals[0];
    expect(iv!.tier).toBe("unknown");
    expect(iv!.rounds).toBeNull();
    expect(iv!.variants.previous.predicted).toBeNull();
    expect(iv!.variants.previous.error).toBeNull();
    expect(iv!.variants.previous.high).toBeCloseTo(20, 1);
    expect(iv!.variants.previous.low).toBeLessThan(1);
    expect(iv!.variants.previous.consistent).toBe(true);
    expect(h.point.previous.n).toBe(0);
    expect(h.grade.previous).toBe("insufficient");
    expect(iv!.variants.previous.impliedRounds).toBeGreaterThan(0);
    expect(iv!.maxRounds).toBe(5);
  });

  it("scores recorded rounds, a recorded zero included, and more rounds predict lower TF", () => {
    const run = (rounds: number) => runHindcast([area("A", [sv(2020, 15), sv(2023, 5, null, "impact", rounds)])]).intervals[0];
    const none = run(0), two = run(2), three = run(3);
    expect(none!.tier).toBe("recorded");
    expect(none!.variants.previous.predicted).toBeCloseTo(15, 1);
    expect(none!.variants.previous.error).toBeCloseTo(10, 1);
    expect(two!.variants.previous.predicted!).toBeLessThan(15);
    expect(three!.variants.previous.predicted!).toBeLessThan(two!.variants.previous.predicted!);
    expect(two!.variants.previous.pi!.q025).toBeLessThanOrEqual(two!.variants.previous.predicted!);
    expect(two!.variants.previous.pi!.q975).toBeGreaterThanOrEqual(two!.variants.previous.predicted!);
  });

  it("takes no treatment before a surveillance survey, which equals the no-change benchmark when calibrated to the previous survey", () => {
    const h = runHindcast([area("A", [sv(2017, 12), sv(2021, 4), sv(2023, 3, null, "surveillance")])]);
    const iv = h.intervals[1];
    expect(iv!.tier).toBe("surveillance");
    expect(iv!.recorded).toBeNull();
    expect(iv!.variants.previous.predicted).toBeCloseTo(4, 2);
    expect(h.point.previous.skill).toBe(0);
    // Transmission fixed at the first survey lets TF return towards 12%.
    expect(iv!.variants.first.predicted!).toBeGreaterThan(4);
    expect(iv!.variants.first.predicted!).toBeLessThan(12);
  });

  it("cannot reproduce a rise when calibrated to the previous survey, but can with transmission fixed at the first", () => {
    const h = runHindcast([area("Machina", [sv(2017, 28.96), sv(2022, 7.21), sv(2025, 13.89)])]);
    const rise = h.intervals[1];
    expect(rise!.variants.previous.consistent).toBe(false);
    expect(rise!.variants.first.consistent).toBe(true);
    expect(h.unknown.previous.outside.map((x) => x.lga)).toEqual(["Machina"]);
    expect(h.unknown.first.consistent).toBe(2);
    const r = replay(rise!, "first");
    expect(r.centralKind).toBe("implied");
    expect(r.upper[r.upper.length - 1]!.tf).toBeCloseTo(rise!.variants.first.high, 1);
  });

  it("predicts each TT survey only from the surveys before it", () => {
    const h = runHindcast([area("A", [sv(2017, null, 1), sv(2020, null, 0.5), sv(2023, null, 0.4)])]);
    expect(h.tt.checks.map((c) => [c.year, c.rule, c.priorSurveys])).toEqual([[2020, "carried", 1], [2023, "trend", 2]]);
    expect(h.tt.checks[0]!.predicted).toBe(1);
    expect(h.tt.checks[1]!.predicted).toBeCloseTo(0.25, 2);
    expect(h.tt.score.n).toBe(2);
    expect(h.tt.score.naiveMae).toBeCloseTo((0.5 + 0.1) / 2, 6);
  });

  it("grades reliance on the stated criteria", () => {
    const s = (over: Partial<Score>): Score => ({ n: 10, mae: 1, bias: 0, rmse: 1, naiveMae: 2, skill: 0.5, agree: 9, consistent: 0, maeCi: null, vsNoChange: { value: -1, low: -1.5, high: -0.5 }, cover: null, ...over });
    expect(gradeOf(s({ n: HINDCAST.minTests - 1 }))).toBe("insufficient");
    expect(gradeOf(s({}))).toBe("supported");
    // An error difference whose interval includes zero is not enough.
    expect(gradeOf(s({ vsNoChange: { value: -1, low: -1.5, high: 0.2 } }))).toBe("partial");
    expect(gradeOf(s({ agree: 7 }))).toBe("partial");
    expect(gradeOf(s({ mae: 3, agree: 5 }))).toBe("not-supported");
  });

  it("holds the result for the same set of areas and ignores areas with one survey", () => {
    const lgas = [area("A", [sv(2017, 10)]), area("B", [sv(2017, 10), sv(2019, 4)])];
    const h = runHindcast(lgas);
    expect(runHindcast(lgas)).toBe(h);
    expect(h.lgas).toBe(1);
    expect(h.intervals).toHaveLength(1);
  });

  it("compares every simple forecast on the same intervals and quantifies error and interval uncertainty", () => {
    const lgas = [
      area("Bade", [sv(2017, 10.84), sv(2021, 4.1), sv(2023, 3.41, null, "surveillance")]),
      area("Gujba", [sv(2017, 10.06), sv(2020, 4, null, "impact", 2)]),
    ];
    const h = runHindcast(lgas);
    const model = h.point.previous;
    expect(model.n).toBe(2);
    expect(model.maeCi).not.toBeNull();
    expect(model.vsNoChange).not.toBeNull();
    expect(model.cover).not.toBeNull();
    expect(model.cover!.p50).toBeLessThanOrEqual(model.cover!.p80);
    expect(model.cover!.p80).toBeLessThanOrEqual(model.cover!.p95);
    expect(model.cover!.p95).toBeLessThanOrEqual(model.n);
    expect(model.cover!.width95).toBeGreaterThan(0);
    for (const id of ["nochange", "trend", "pooled"] as const) {
      expect(h.baselines[id].n).toBe(model.n);
      expect(h.baselines[id].mae).not.toBeNull();
      expect(h.baselines[id].maeCi).not.toBeNull();
      expect(h.baselines[id].cover).toBeNull();
    }
    expect(h.baselines.nochange.mae).toBe(model.naiveMae);
    expect(["nochange", "trend", "pooled"]).toContain(h.bestBaseline);
    // Fresh but identical survey arrays must produce the same seeded intervals and bootstrap ranges.
    const repeat = runHindcast(lgas.map((l) => area(l.lga, l.surveys.map((s) => ({ ...s })))));
    expect(repeat.point.previous).toEqual(model);
    expect(repeat.baselines).toEqual(h.baselines);
  });

  it("states the conditions needed for the observed Bursari, Machina and Yunusari rises without filling unknown rounds", () => {
    const lgas = [
      area("Machina", [sv(2017, 28.96), sv(2022, 7.21), sv(2025, 13.89)]),
      area("Bursari", [sv(2017, 17.87), sv(2021, 5.19), sv(2023, 9.48), sv(2025, 3.12)]),
      area("Yunusari", [sv(2017, 25.79), sv(2024, 8.56), sv(2026, 16.55)]),
    ];
    const h = runHindcast(lgas);
    expect(h.rises.map((r) => r.interval.lga)).toEqual(["Machina", "Bursari", "Yunusari"]);
    for (const rise of h.rises) {
      expect(rise.interval.tier).toBe("unknown");
      expect(rise.interval.rounds).toBeNull();
      expect(rise.interval.variants.previous.consistent).toBe(false);
      expect(rise.interval.variants.open.consistent).toBe(true);
      expect(rise.minReturn).not.toBeNull();
      expect(rise.minReturn!).toBeGreaterThan(0);
      expect(rise.minReturn!).toBeLessThanOrEqual(1);
    }
    expect(h.rises.find((r) => r.interval.lga === "Machina")!.maxRoundsAtFullReturn).toBe(1);
    expect(h.rises.find((r) => r.interval.lga === "Bursari")!.maxRoundsAtFullReturn).toBe(0);
    expect(h.rises.find((r) => r.interval.lga === "Yunusari")!.maxRoundsAtFullReturn).toBe(0);
  });
});
