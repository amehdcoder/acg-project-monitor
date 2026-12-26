import { describe, expect, it } from "vitest";
import { analyseDuplicateCommunities, communityDistancePage, formatCommunityDistance, type CommunityVisit } from "./duplicateCommunities";
const visit = (id: string, patch: Partial<CommunityVisit> = {}): CommunityVisit => ({ id, name: "Gwammaja", facility: "Gwammaja PHC", state: "Kano", lga: "Dala", ward: "Gwammaja", monitor: "Amina", date: "2026-12-12", gps: "12 8 0 10", ...patch });
describe("same-community review", () => {
  it("displays only communities submitted more than once", () => {
    const r = analyseDuplicateCommunities([
      visit("repeat-a"), visit("repeat-b", { monitor: "Joseph" }),
      visit("single", { name: "Once Only", facility: "Once Only PHC" }),
    ]);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.visits.map((v) => v.id)).toEqual(["repeat-a", "repeat-b"]);
    expect(r.groups[0]!.monitors).toEqual(["Amina", "Joseph"]);
  });
  it("groups community and facility spelling variants in the same ward", () => {
    const r = analyseDuplicateCommunities([visit("a"), visit("b", { name: "Gwammajah", facility: "Gwammajah PHC" }), visit("c", { facility: "Gwammaja Primary Health Centre" })]);
    expect(r.groups).toHaveLength(1); expect(r.groups[0]!.visits).toHaveLength(3); expect(r.groups[0]!.match).toBe("fuzzy");
  });
  it.each(["ward", "lga", "state", "facility"] as const)("does not merge different %s", (key) => {
    expect(analyseDuplicateCommunities([visit("a"), visit("b", { [key]: "Different place" })]).groups).toHaveLength(0);
  });
  it("excludes missing scope and placeholder communities rather than guessing", () => {
    const r = analyseDuplicateCommunities([visit("a", { ward: "" }), visit("b", { name: "N/A" }), visit("c", { facility: "" })]);
    expect(r.excluded).toBe(3); expect(r.checked).toBe(0); expect(r.groups).toEqual([]);
  });
  it("keeps numbered communities distinct even with nearly identical names", () => {
    expect(analyseDuplicateCommunities([visit("a", { name: "Gwammaja 1" }), visit("b", { name: "Gwammaja 2" })]).groups).toEqual([]);
  });
  it("distinguishes same/different monitors without fuzzy-merging people", () => {
    const r = analyseDuplicateCommunities([visit("a"), visit("b", { monitor: " amina " }), visit("c", { monitor: "Aminah" })]);
    expect(r.groups[0]!.monitors).toHaveLength(2); expect(r.groups[0]!.monitorType).toBe("different");
    expect(analyseDuplicateCommunities([visit("a"), visit("b", { monitor: " amina " })]).groups[0]!.monitorType).toBe("same");
  });
  it("does not certify the same monitor when any monitor name is absent", () => {
    const g = analyseDuplicateCommunities([visit("a"), visit("b", { monitor: "" })]).groups[0];
    expect(g!.monitorType).toBe("unknown"); expect(g!.missingMonitors).toBe(1);
  });
  it("prevents transitive fuzzy match chains", () => {
    const r = analyseDuplicateCommunities([visit("a", { name: "abcdefghij" }), visit("b", { name: "abcdefghiX" }), visit("c", { name: "abcdefgYYX" })]);
    expect(r.groups).toHaveLength(1); expect(r.groups[0]!.visits.map((v) => v.id)).toEqual(["a", "b"]);
  });
  it("retains GPS-missing repeat visits and calculates all multiple-visit distances", () => {
    const g = analyseDuplicateCommunities([visit("a", { gps: "0 1" }), visit("b", { gps: "0 2" }), visit("c", { gps: "0 3" }), visit("d", { gps: "" })]).groups[0];
    const { rows, total } = communityDistancePage(g!.visits);
    expect(g!.missingGps).toBe(1); expect(g!.uniquePoints).toBe(3); expect(total).toBe(6);
    expect(rows[0]!.metres).toBeCloseTo(111195.0802, 2); expect(rows[1]!.metres).toBeCloseTo(222390.1605, 2);
    expect(rows.filter((r) => r.metres == null)).toHaveLength(3);
    expect(formatCommunityDistance(null)).toContain("GPS missing");
  });
  it("zero means identical captured coordinates, not absent GPS", () => {
    const g = analyseDuplicateCommunities([visit("a"), visit("b")]).groups[0];
    expect(communityDistancePage(g!.visits).rows[0]!.metres).toBe(0); expect(formatCommunityDistance(0)).toContain("same coordinates");
  });
  it("pages all n(n-1)/2 pairs exactly once without an n² allocation", () => {
    const g = analyseDuplicateCommunities(Array.from({ length: 8 }, (_, i) => visit(String(i)))).groups[0];
    const rows = Array.from({ length: 6 }, (_, i) => communityDistancePage(g!.visits, i + 1, 5).rows).flat();
    expect(rows).toHaveLength(28); expect(new Set(rows.map((r) => `${r.a.id}|${r.b.id}`)).size).toBe(28);
    const large = analyseDuplicateCommunities(Array.from({ length: 11220 }, (_, i) => visit(String(i)))).groups[0];
    expect(communityDistancePage(large!.visits, 1000).rows).toHaveLength(20);
    expect(communityDistancePage(large!.visits).total).toBe(62938590);
  });
});
