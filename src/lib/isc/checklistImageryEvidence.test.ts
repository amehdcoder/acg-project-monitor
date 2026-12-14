import { describe, expect, it } from "vitest";
import { parseImageryCitations } from "./checklistImageryEvidence";
const citation = { layerId: 4, attributes: { SOURCE: "Vantor", SOURCE_INFO: "Vivid", "DATE (YYYYMMDD)": "20250111", "RESOLUTION (M)": "0.31", "ACCURACY (M)": "5", FROM_CACHE_LEVEL: "12", TO_CACHE_LEVEL: "18" } };
describe("satellite source evidence", () => {
  it("reports actual source acquisition date and resolution for the selected zoom", () => {
    expect(parseImageryCitations({ results: [citation] }, 18)).toMatchObject([{ date: "2025-01-11", resolutionM: .31, accuracyM: 5, source: "Vantor · Vivid" }]);
    expect(parseImageryCitations({ results: [citation] }, 19)).toEqual([]);
  });
  it("never turns missing or Null metadata into zero resolution or a current date", () => {
    expect(parseImageryCitations({ results: [{ layerId: 4, attributes: { "RESOLUTION (M)": "Null" } }] }, 18)).toMatchObject([{ date: "", resolutionM: null, accuracyM: null }]);
    expect(() => parseImageryCitations({ error: {} }, 18)).toThrow();
  });
});