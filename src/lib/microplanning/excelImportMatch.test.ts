import { describe, it, expect } from "vitest";
import { suggestColumnMapping, parseRows, matchExisting } from "./excelImportMatch";

describe("excel import matching", () => {
  it("maps loosely worded headers to dashboard fields", () => {
    const m = suggestColumnMapping(["State", "LGA Name", "Ward", "Health Facility", "Village", "Total Pop", "Latitude", "Longitude", "Trachoma 7-14 yrs", "No. of HHs"]);
    expect(m.map((x) => x.field)).toEqual(["state", "lga", "ward", "flhf_name", "community_name", "estimated_total_population", "community_latitude", "community_longitude", "trachoma_7_14y", "number_of_households"]);
  });
  it("flags missing required fields and sums trachoma ages when total is absent", () => {
    const rows = [["State", "LGA", "Ward", "FLHF", "Community", "T0", "T6"], ["Kano", "Ungogo", "Bachirawa", "PHC A", "Gidan Y", 10, 20], ["Kano", "", "", "", "", 1, 1]];
    const p = parseRows(rows, 0, { 0: "state", 1: "lga", 2: "ward", 3: "flhf_name", 4: "community_name", 5: "trachoma_0_5_months", 6: "trachoma_6m_6y" });
    expect(p[0]!.errors).toEqual([]); expect(p[0]!.data["estimated_total_population"]).toBe(30);
    expect(p[1]!.errors.length).toBeGreaterThan(0);
  });
  it("matches existing records despite spelling noise, not different communities", () => {
    const ex = [{ id: "1", lga: "Ungogo", ward: "Bachirawa", flhf_name: "PHC Bachirawa", community_name: "Gidan Yusuf", settlement_name: "" }];
    expect(matchExisting({ lga: "UNGOGO LGA", ward: "Bachirawa", flhf_name: "Bachirawa PHC", community_name: "Gidan Yusif", settlement_name: "" }, ex).existingId).toBe("1");
    expect(matchExisting({ lga: "Ungogo", ward: "Bachirawa", flhf_name: "PHC Bachirawa", community_name: "Tudun Wada", settlement_name: "" }, ex).existingId).toBeNull();
  });
});
