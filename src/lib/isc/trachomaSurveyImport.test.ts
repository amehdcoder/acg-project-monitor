import { describe, expect, it } from "vitest";
import { classifyHeader, matchName, parseSurveySheet, parseSurveyWorkbook } from "./trachomaSurveyImport";
import { analyseTrachoma } from "./trachomaAnalysis";

const YOBE = ["Bade", "Bursari", "Damaturu", "Geidam", "Machina", "Yunusari", "Yusufari"];
const opts = { states: ["Yobe", "Kano"], lgasForState: (s: string) => (s === "Yobe" ? YOBE : ["Dala"]), fileLabel: "key-results.xlsx" };

// Layout of a Tropical Data "Key Results" sheet: notes, group headings, then the real header row.
const tropical = [
  ["Explanatory notes"],
  ["1 Type indicates the type of survey (baseline, impact, surveillance, or TT-only)"],
  [],
  [null, null, null, null, null, null, null, "Counts", null, "TF", "TT", null],
  [null, null, null, null, null, null, null, null, null, null, "where TT is upper and/or lower eyelid trichiasis (v1 EUs)", "where TT is upper eyelid trichiasis (v2, v3 EUs)"],
  ["EU", "Country", "Admin1\ne.g. Region, State", "Admin2\ne.g. District, LGA, Zone", "Admin3\ne.g. Sub-district, Woreda", "Survey type1,2", "Completion date3", "# Clusters surveyed", "# 1–9-year-olds examined", "Age-adjusted TF prevalence", "Age- and gender-adjusted TT unknown to the health system4 prevalence", "Age- and gender-adjusted TT \nunknown to the health system4\nprevalence"],
  ["20017", "Nigeria", "Yobe", "Geidan", null, "baseline v1", new Date(Date.UTC(2017, 7, 30)), 25, 1198, 0.230553155, 0.012653145, null],
  ["80365", "Nigeria", "Yobe", "Machina", null, "impact v1", new Date(Date.UTC(2017, 8, 18)), 24, 1140, 0.289602506, 0.019703931, null],
  ["82229", "Nigeria", "Yobe", "Machina", null, "impact v3", new Date(Date.UTC(2025, 5, 16)), 30, 2000, 0.138923059, null, 0.00533176348],
  ["60962", "Nigeria", "Yobe", "Bade", null, "surveillance v2", 45275, 30, 2199, 0.03409367, null, 0],
  ["99999", "Nigeria", "Yobe", "Yusufari", null, "impact v2", new Date(Date.UTC(2022, 11, 24)), 25, 1100, null, null, null],
];

describe("recognising prevalence columns", () => {
  it("tells TF, TT, area and count headings apart", () => {
    expect(classifyHeader("Age-adjusted TF prevalence")).toBe("tf");
    expect(classifyHeader("Age- and gender-adjusted TT unknown to the health system4 prevalence")).toBe("tt");
    expect(classifyHeader("# 1–9-year-olds examined")).toBeNull();
    expect(classifyHeader("Admin2\ne.g. District, LGA, Zone")).toBe("lga");
    expect(classifyHeader("Admin3\ne.g. Sub-district, Woreda")).toBeNull();
    expect(classifyHeader("TF 95% CI lower")).toBe("tfLow");
    expect(classifyHeader("Year of survey")).toBe("year");
  });

  it("reads a Tropical Data key-results sheet: proportions become percent, both TT columns are used", () => {
    const r = parseSurveySheet(tropical, opts);
    expect(r.headerRow).toBe(6);
    expect(r.scale).toBe("proportion");
    expect(r.rows).toHaveLength(4);
    const geidam = r.rows[0];
    expect(geidam).toMatchObject({ state: "Yobe", lga: "Geidam", rawLga: "Geidan", survey_year: 2017, survey_type: "baseline", tf_prevalence: 23.06, tt_prevalence: 1.265 });
    expect(geidam!.notes).toMatch(/Geidan/);
    expect(geidam!.source).toBe("key-results.xlsx · EU 20017 · baseline v1 · fieldwork completed 2017-08-30");
    expect(r.rows[2]).toMatchObject({ lga: "Machina", survey_year: 2025, survey_type: "impact", tf_prevalence: 13.89, tt_prevalence: 0.533 });
    expect(r.rows[3]).toMatchObject({ lga: "Bade", survey_year: 2023, survey_type: "surveillance", tf_prevalence: 3.41, tt_prevalence: 0 });
    expect(r.skipped).toEqual([{ rowNumber: 11, reason: "Yusufari: no TF or TT value" }]);
  });

  it("reads a simple percent table with grouped headings, a year column and no State column", () => {
    const grid = [
      ["LGA", "Year", "TF", null, null, "TT"],
      [null, null, "Prevalence (%)", "Lower CI", "Upper CI", "Prevalence (%)"],
      ["Dala", 2024, "9.6%", 7, 12.5, 0.28],
      ["Dala", 2021, 14.2, null, null, null],
      ["Ungogo", 2024, null, null, null, "0.15"],
      ["Kura", "n/a", 6, null, null, null],
      ["Gaya", 2024, 140, null, null, null],
    ];
    const r = parseSurveySheet(grid, { defaultState: "Kano" });
    expect(r.headerRow).toBe(2);
    expect(r.scale).toBe("percent");
    expect(r.rows.map((x) => [x.lga, x.survey_year, x.tf_prevalence, x.tt_prevalence])).toEqual([["Dala", 2024, 9.6, 0.28], ["Dala", 2021, 14.2, null], ["Ungogo", 2024, null, 0.15]]);
    expect(r.rows[0]).toMatchObject({ state: "Kano", tf_ci_low: 7, tf_ci_high: 12.5, survey_type: "other" });
    expect(r.skipped.map((s) => s.reason)).toEqual(["Kura: no usable survey year", "Gaya: TF 140% is outside 0–100%"]);
    expect(parseSurveySheet(grid).warnings.join(" ")).toMatch(/State/);
  });

  it("keeps one line per LGA, year and survey type and can be told the unit", () => {
    const grid = [["State", "LGA", "Survey type", "Year", "TF prevalence"], ["Yobe", "Bade", "impact", 2021, 0.9], ["Yobe", "Bade", "Impact (TIS)", 2021, 0.8]];
    expect(parseSurveySheet(grid).rows).toMatchObject([{ tf_prevalence: 80 }]);
    const pct = parseSurveySheet(grid, { scale: "percent" });
    expect(pct.rows).toMatchObject([{ tf_prevalence: 0.8, survey_type: "impact" }]);
    expect(pct.skipped).toHaveLength(1);
  });

  it("picks the sheet that holds the results and reports when nothing is recognised", () => {
    const r = parseSurveyWorkbook([{ name: "Notes", grid: [["About this file"]] }, { name: "Key Results", grid: tropical }], opts);
    expect(r.sheet).toBe("Key Results");
    expect(parseSurveySheet([["Name", "Score"], ["A", 1]]).rows).toHaveLength(0);
  });

  it("corrects only clear near-spellings of LGA names", () => {
    expect(matchName("Geidan", YOBE)).toBe("Geidam");
    expect(matchName("yusufari ", YOBE)).toBe("Yusufari");
    expect(matchName("Yunufari", YOBE)).toBe("Yunufari"); // equally close to Yunusari and Yusufari
    expect(matchName("Potiskum", YOBE)).toBe("Potiskum");
  });
});

describe("surveys reach the LGA analysis despite spelling differences", () => {
  it("links a survey recorded as Geidam to households reported under Geidan", () => {
    const hh = [{ State: "Yobe", LGA: "Geidan", MDA_Campaign_Type: "Trachoma" }, { State: "Yobe", LGA: "Machina", MDA_Campaign_Type: "Trachoma" }];
    const surveys = [{ state: "Yobe", lga: "Geidam", survey_year: 2024, survey_type: "impact", tf_prevalence: 4.51, tt_prevalence: 0.03 }, { state: "Kano", lga: "Machina", survey_year: 2024, survey_type: "impact", tf_prevalence: 20, tt_prevalence: null }];
    const a = analyseTrachoma(hh, surveys, () => "", 2026);
    expect(a.lgas.find((l) => l.lga === "Geidan")!.lastTf!.tf_prevalence).toBe(4.51);
    expect(a.lgas.find((l) => l.lga === "Machina")!.lastTf).toBeNull();
  });

  it("never gives one LGA the surveys of a different LGA with a similar name", () => {
    const hh = [{ State: "Yobe", LGA: "Yusufari", MDA_Campaign_Type: "Trachoma" }];
    const yunusari = { state: "Yobe", lga: "Yunusari", survey_year: 2026, survey_type: "impact", tf_prevalence: 16.55, tt_prevalence: 0.439 };
    const own = { state: "Yobe", lga: "Yusufari", survey_year: 2022, survey_type: "impact", tf_prevalence: 10.55, tt_prevalence: 0.58 };
    const withOwn = analyseTrachoma(hh, [own, yunusari], () => "", 2026).lgas[0];
    expect(withOwn!.surveys).toHaveLength(1);
    expect(withOwn!.lastTf!.tf_prevalence).toBe(10.55);
    // Even with no survey of its own, a name two letters away is a different place.
    expect(analyseTrachoma(hh, [yunusari], () => "", 2026).lgas[0]!.lastTf).toBeNull();
    // One letter away is linked only when nothing else competes for the LGA.
    const geidan = [{ State: "Yobe", LGA: "Geidan", MDA_Campaign_Type: "Trachoma" }];
    const g = (lga: string) => ({ state: "Yobe", lga, survey_year: 2024, survey_type: "impact", tf_prevalence: 4.5, tt_prevalence: null });
    expect(analyseTrachoma(geidan, [g("Geidam"), g("Geidat")], () => "", 2026).lgas[0]!.lastTf).toBeNull();
  });
});
