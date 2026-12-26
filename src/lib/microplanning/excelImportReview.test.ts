import { describe, expect, it } from "vitest";
import { buildImportReview, countImportReview } from "./excelImportMatch";

const mapping = {
  0: "state", 1: "lga", 2: "ward", 3: "flhf_name", 4: "community_name",
  5: "settlement_name", 6: "estimated_total_population", 7: "notes",
};

function workbookRows(count: number, start = 0) {
  return [
    ["State", "LGA", "Ward", "FLHF", "Community", "Settlement", "Population", "Notes"],
    ...Array.from({ length: count }, (_, offset) => {
      const index = start + offset;
      return ["Kano", `LGA ${index % 44}`, `Ward ${index % 11}`, `PHC ${index % 20}`, `Community ${index}`, index % 2 ? "" : `Settlement ${index}`, 100 + index, index === 0 ? "Uploaded evidence" : ""];
    }),
  ];
}

describe("large Excel review preparation", () => {
  it("reviews 5,000 mixed new and matched rows without duplicates", () => {
    const existing = Array.from({ length: 2500 }, (_, index) => ({
      id: `record-${index}`, state: "Kano", lga: `LGA ${index % 44}`,
      ward: `Ward ${index % 11}`, flhf_name: `PHC ${index % 20}`,
      community_name: `Community ${index}`, settlement_name: index % 2 ? "" : `Settlement ${index}`,
      community_latitude: 12, community_longitude: 8, notes: "Original notes",
    }));
    const review = buildImportReview(workbookRows(5000), 0, mapping, existing);
    const counts = countImportReview(review);
    expect(counts).toEqual({ create: 2500, update: 2500, skip: 0, warn: 0 });
    expect(new Set(review.filter((row) => row.matchId).map((row) => row.matchId)).size).toBe(2500);
    expect(review[0]!.data["notes"]).toBe("Uploaded evidence");
    expect(review[1]!.data["notes"]).toBe("Original notes");
    expect(review[1]!.data["community_latitude"]).toBe(12);
  });

  it("skips repeated uploaded places and keeps invalid rows visible", () => {
    const rows = workbookRows(2);
    rows.push(rows[1]!);
    rows[2]![1] = "";
    const review = buildImportReview(rows, 0, mapping, []);
    expect(countImportReview(review)).toEqual({ create: 1, update: 0, skip: 2, warn: 0 });
    expect(review[1]!.errors).toContain("Missing LGA");
    expect(review[2]!.errors).toContain("Repeated in this file");
  });

  it("keeps numbered places distinct instead of matching or skipping them", () => {
    const existing = [{ id: "r1", state: "Kano", lga: "Ajingi", ward: "Gafasa", flhf_name: "Gafasa PHC", community_name: "Unguwa 2", settlement_name: "" }];
    const rows = [["State", "LGA", "Ward", "FLHF", "Community", "Settlement", "Population", "Notes"],
      ["Kano", "Ajingi", "Gafasa", "Gafasa PHC", "Unguwa 2", "", 10, ""],
      ["Kano", "Ajingi", "Gafasa", "Gafasa PHC", "Unguwa 3", "", 20, ""]];
    const review = buildImportReview(rows, 0, mapping, existing);
    expect(review.map((r) => r.action)).toEqual(["update", "create"]);
  });

  it("never lets a misspelt row take a record an exact row already matched", () => {
    const existing = [{ id: "r1", state: "Kano", lga: "Kabo", ward: "Dugabau", flhf_name: "Dugabau PHC", community_name: "Agalawa Shitu", settlement_name: "" }];
    const rows = [["State", "LGA", "Ward", "FLHF", "Community", "Settlement", "Population", "Notes"],
      ["Kano", "Kabo", "Dugabau", "Dugabau PHC", "Agalawa Shitu", "", 10, ""],
      ["Kano", "Kabo", "Dugabau", "Dugabau PHC", "Agalawa Shittu", "", 20, ""]];
    const review = buildImportReview(rows, 0, mapping, existing);
    expect(review.map((r) => [r.action, r.matchId])).toEqual([["update", "r1"], ["create", null]]);
  });
});
