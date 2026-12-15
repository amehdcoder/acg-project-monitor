import { describe, expect, it } from "vitest";
import { analyseTrachoma, clusterRatio, forecastTf, whoRounds, whoAction } from "./trachomaAnalysis";
import { summariseChildObservations, resolveChecklistValue } from "@/components/IntegratedSupervisory/checklistSchema";

const child = (eye: string, nasal: string, flies = "yes") => ({
  "Respondent_Interview/group_kv4ey52/Face_is_clean_and_no_eye_discharge": eye,
  "Respondent_Interview/group_kv4ey52/Face_is_clean_and_no_nasal_discharge": nasal,
  "Respondent_Interview/group_kv4ey52/No_flies_on_face_at_time_of_visit": flies,
});

describe("child facial-cleanliness summary", () => {
  it("counts a clean face only when both ocular and nasal discharge are absent", () => {
    const s = summariseChildObservations({ "Respondent_Interview/group_kv4ey52": [child("yes", "yes"), child("yes", "no", "no"), child("no", "yes")] });
    expect(s.fc_n).toBe(3);
    expect(s.fc_clean_face).toBe(1);
    expect(s.fc_flies_no).toBe(1);
  });
  it("returns nothing for households without child observations", () => {
    expect(summariseChildObservations({ swallow: "x" })).toEqual({});
  });
});

describe("WHO trachoma rules", () => {
  it("schedules azithromycin rounds by last TF band", () => {
    expect([3, 7, 15, 35, 60].map(whoRounds)).toEqual([0, 1, 3, 5, 7]);
  });
  it("advises stopping MDA below 5% TF and surgery above 0.2% TT", () => {
    const a = whoAction(4, 0.5);
    expect(a).toMatch(/stop azithromycin/);
    expect(a).toMatch(/intensify TT/);
  });
  it("forecast declines each round and faster with higher coverage", () => {
    const lo = forecastTf(20, 2025, 60, 50, 0.45, 3), hi = forecastTf(20, 2025, 90, 50, 0.45, 3);
    expect(lo[0].tf).toBeLessThan(20);
    expect(lo[2].tf).toBeLessThan(lo[0].tf);
    expect(hi[2].tf).toBeLessThan(lo[2].tf);
  });
  it("cluster ratio estimate pools children across households", () => {
    const e = clusterRatio([[1, 2], [2, 2], [0, 0]]);
    expect(e.pct).toBe(75);
    expect(e.clusters).toBe(2);
  });
});

describe("analyseTrachoma", () => {
  const hh = (lga: string, clean: number, known: number, swallow: string, campaign = "trachoma") => ({
    State: "Kano", LGA: lga, MDA_Campaign_Type: campaign, swallow, fc_n: known, fc_face_known: known, fc_clean_face: clean,
  });
  it("analyses only Trachoma-campaign households and uses survey TF when recorded", () => {
    const rows = [hh("Dala", 1, 2, "Swallowed_all_offered_1"), hh("Dala", 2, 2, "Did_not_swallow_any_offered_1"), hh("Ungogo", 0, 2, "Swallowed_all_offered_1"), hh("Dala", 0, 5, "Swallowed_all_offered_1", "schistosomiasis")];
    const a = analyseTrachoma(rows, [{ state: "Kano", lga: "Dala", survey_year: 2024, survey_type: "impact", tf_prevalence: 12, tt_prevalence: 0.3 }], resolveChecklistValue, 2026);
    const dala = a.lgas.find((l) => l.lga === "Dala")!;
    expect(dala.households).toBe(2);
    expect(dala.cleanFace.pct).toBe(75);
    expect(dala.coverage.pct).toBe(50);
    expect(dala.evidence).toBe("measured");
    expect(dala.forecast.length).toBe(3);
    expect(dala.drivers[0].id).toBe("coverage");
    const ung = a.lgas.find((l) => l.lga === "Ungogo")!;
    expect(ung.evidence).toBe("modelled");
    expect(ung.indicativeTf!.value).toBeGreaterThan(0);
    expect(ung.forecast).toEqual([]);
  });
});

describe("survey history and missing prevalence", () => {
  const hh = (lga: string) => ({ State: "Kano", LGA: lga, MDA_Campaign_Type: "trachoma", swallow: "Swallowed_all_offered_1", fc_n: 2, fc_face_known: 2, fc_clean_face: 1 });
  const surveys = [
    { state: "Kano", lga: "Dala", survey_year: 2021, survey_type: "baseline", tf_prevalence: 18.4, tt_prevalence: 0.41 },
    { state: "Kano", lga: "Dala", survey_year: 2024, survey_type: "impact", tf_prevalence: 9.6, tt_prevalence: 0.28, mda_rounds_since: 3 },
    { state: "Kano", lga: "Ungogo", survey_year: 2023, survey_type: "impact", tf_prevalence: null, tt_prevalence: 0.15 },
  ];
  const a = analyseTrachoma([hh("Dala"), hh("Ungogo")], surveys, resolveChecklistValue, 2026);
  it("calibrates the forecast from paired surveys and uses the latest TF", () => {
    const d = a.lgas.find((l) => l.lga === "Dala")!;
    expect(d.lastTf!.tf_prevalence).toBe(9.6);
    expect(d.epsilon.basis).toMatch(/Calibrated/);
    expect(d.trend!.annualChange).toBeLessThan(0);
    expect(d.ttForecast!.value).toBeLessThan(0.28);
  });
  it("a TT-only survey keeps TF modelled but still projects TT", () => {
    const u = a.lgas.find((l) => l.lga === "Ungogo")!;
    expect(u.evidence).toBe("modelled");
    expect(u.indicativeTf).not.toBeNull();
    expect(u.ttForecast!.value).toBe(0.15);
    expect(u.action).toMatch(/No TF survey/);
  });
});

import { eliminationStatus, trachomaInsights, supervisionByLga } from "./trachomaAnalysis";
describe("WHO threshold deep-dive", () => {
  const hh = (lga: string, swallow = "Swallowed_all_offered_1") => ({ State: "Kano", LGA: lga, MDA_Campaign_Type: "trachoma", swallow, fc_n: 2, fc_face_known: 2, fc_clean_face: 1 });
  const surveys = [
    { state: "Kano", lga: "Dala", survey_year: 2024, survey_type: "impact", tf_prevalence: 12, tt_prevalence: 0.3 },
    { state: "Kano", lga: "Fagge", survey_year: 2024, survey_type: "impact", tf_prevalence: 3, tt_prevalence: 0.1 },
    { state: "Kano", lga: "Gwale", survey_year: 2024, survey_type: "impact", tf_prevalence: 4, tt_prevalence: 0.5 },
  ];
  const a = analyseTrachoma([hh("Dala", "Did_not_swallow_any_offered_1"), hh("Fagge"), hh("Gwale"), hh("Kura")], surveys, resolveChecklistValue, 2026);
  const status = Object.fromEntries(a.lgas.map((l) => [l.lga, eliminationStatus(l)]));
  it("classifies LGAs strictly by TF < 5% and TT < 0.2%", () => {
    expect(status).toMatchObject({ Dala: "tf-above", Fagge: "both-met", Gwale: "tf-met-tt-above" });
    expect(status.Kura).toMatch(/^unmeasured/);
  });
  it("produces threshold insights including coverage and readiness gaps", () => {
    const parents = [{ State: "Kano", LGA: "Dala", MDA_Campaign_Type: "trachoma", Is_Dose_Pole_Available: "no", Any_SAE_Complain: "no" }];
    const ids = trachomaInsights(a, supervisionByLga(parents, resolveChecklistValue)).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["active", "active-coverage", "both", "tt", "readiness"]));
  });
});

describe("Trachoma submissions without child observations", () => {
  const hh = (swallow: string, latrine = "No_facilities_or_bush") => ({ State: "Yobe", LGA: "Machina", MDA_Campaign_Type: "trachoma", swallow, What_type_of_Laterin_our_school_household: latrine });
  const a = analyseTrachoma([hh("Swallowed_all_offered_1"), hh("Swallowed_(but_not_all_offered)"), hh("Swallowed_all_offered_1", "Pit_Laterine"), hh("Swallowed_all_offered_1", "Pit_Laterine")], [], resolveChecklistValue, 2026);
  it("counts only full doses as coverage", () => {
    expect(a.lgas[0].coverage.num).toBe(3);
    expect(a.lgas[0].coverage.den).toBe(4);
  });
  it("reports missing observations, environmental risk and readiness gaps without a TF survey", () => {
    expect(eliminationStatus(a.lgas[0])).toBe("no-evidence");
    const parents = [{ State: "Yobe", LGA: "Machina", MDA_Campaign_Type: "trachoma", Is_Medicine_Inventory_Availabl: "no" }];
    const ids = trachomaInsights(a, supervisionByLga(parents, resolveChecklistValue)).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["no-observations", "environment", "readiness", "no-surveys"]));
  });
});

import { surveyIntervals, assumedRounds } from "./trachomaAnalysis";
describe("MDA rounds between surveys", () => {
  const hh = (lga: string) => ({ State: "Yobe", LGA: lga, MDA_Campaign_Type: "trachoma" });
  const sv = (lga: string, year: number, tf: number | null, rounds?: number | null) => ({ id: `${lga}${year}`, state: "Yobe", lga, survey_year: year, survey_type: "impact", tf_prevalence: tf, tt_prevalence: 0.3, mda_rounds_since: rounds });
  const surveys = [
    sv("Machina", 2017, 28.96), sv("Machina", 2022, 7.21), sv("Machina", 2025, 13.89),
    sv("Yusufari", 2017, 26.12), sv("Yusufari", 2022, 10.55, 3),
    sv("Gulani", 2017, 4.58), sv("Gulani", 2023, 4.87),
    sv("Bade", 2023, 3.41),
  ];
  const a = analyseTrachoma(["Machina", "Yusufari", "Gulani", "Bade"].map(hh), surveys, resolveChecklistValue, 2026);
  const of = (lga: string) => a.lgas.find((l) => l.lga === lga)!;

  it("suggests WHO-scheduled rounds limited to one per year", () => {
    expect(assumedRounds(28.96, 5)).toBe(3);
    expect(assumedRounds(35, 2)).toBe(2);
    expect(assumedRounds(4.58, 6)).toBe(0);
    const iv = surveyIntervals(surveys);
    expect(iv.map((p) => [p.lga, p.from.survey_year, p.to.survey_year, p.recorded, p.suggested])).toEqual([
      ["Gulani", 2017, 2023, null, 0], ["Machina", 2017, 2022, null, 3], ["Machina", 2022, 2025, null, 1], ["Yusufari", 2017, 2022, 3, 3],
    ]);
  });
  it("uses recorded rounds when entered", () => {
    expect(of("Yusufari").epsilon.source).toBe("recorded");
    expect(of("Yusufari").epsilon.basis).toMatch(/3 round\(s\); observed 26% decline/);
  });
  it("still learns from the observed trend when rounds are not entered, and says it is assumed", () => {
    const m = of("Machina");
    expect(m.epsilon.source).toBe("assumed");
    expect(m.epsilon.basis).toMatch(/2022→2025.*assuming 1 round/);
    expect(m.epsilon.value).toBeLessThan(0.25); // TF rose after the last round: weaker expected response than the 45% prior
    expect(m.forecast.length).toBeGreaterThan(0);
  });
  it("falls back to the prior with one survey or when no MDA was due between surveys", () => {
    expect(of("Bade").epsilon.source).toBe("prior");
    expect(of("Gulani").epsilon.source).toBe("prior");
    expect(of("Bade").epsilon.value).toBe(0.45);
  });
  it("a recorded zero is respected rather than replaced by an assumption", () => {
    const b = analyseTrachoma([hh("Machina")], [sv("Machina", 2022, 7.21), sv("Machina", 2025, 13.89, 0)], resolveChecklistValue, 2026);
    expect(b.lgas[0].epsilon.source).toBe("prior");
  });
});
