import { describe, expect, it } from "vitest";

import { localRepeatMatches, mergeCorrection, namesMatch, repeatDecision, repeatReason, repeatReasonText, repeatRefusal, repeatUnit, type RepeatMatch } from "./repeatEntry";

const base = { year_of_microplanning: 2027, campaign_type: "ntd", mda_type: "trachoma", state: "Kano", lga: "Dala", flhf_name: "Dala PHC", community_name: "Gwammaja" };
const match = (over: Partial<RepeatMatch> = {}): RepeatMatch => ({ at: 0, id: "e1", blocked: false, exact: true, flhf_name: "Dala PHC", community_name: "Gwammaja", settlement_name: null, created_at: "2027-01-01T00:00:00Z", ...over });

describe("names of the same place", () => {
  it("allows small spelling differences and facility wording", () => {
    expect(namesMatch("Gwammaja", "gwamaja")).toBe(true);
    expect(namesMatch("Fada Kofar", "kofar-fada")).toBe(true);
    expect(namesMatch("Dala Primary Health Centre", "Dala PHC", true)).toBe(true);
  });
  it("never joins places told apart by a number, a letter or a numeral, or short names", () => {
    expect(namesMatch("Tudun Wada A", "Tudun Wada B")).toBe(false);
    expect(namesMatch("Ward 1 PHC", "Ward 2 PHC", true)).toBe(false);
    expect(namesMatch("Unguwar Sarki II", "Unguwar Sarki III")).toBe(false);
    expect(namesMatch("Kuka", "Kuki")).toBe(false);
    expect(namesMatch("Kofar Fada", "Kofar Gabas")).toBe(false);
  });
});

describe("a repeated entry", () => {
  it("is declined without an answer and saved over the earlier entry as a correction", () => {
    const declined = repeatDecision([match()], null);
    expect(declined.ok).toBe(false);
    const corrected = repeatDecision([match()], "correction");
    expect(corrected.ok && [...corrected.targets]).toEqual([[0, "e1"]]);
  });
  it("lets a different place through only when the names merely look alike", () => {
    expect(repeatDecision([match()], "different").ok).toBe(false);
    const similar = repeatDecision([match({ exact: false })], "different");
    expect(similar.ok && similar.targets.size).toBe(0);
  });
  it("cannot correct a community recorded by its settlements as a whole", () => {
    const decision = repeatDecision([match({ blocked: true })], "correction");
    expect(decision.ok).toBe(false);
    if (!decision.ok) {
      expect(decision.canCorrect).toBe(false);
      expect(repeatRefusal(decision)).toContain("settlement by settlement");
      expect(repeatReasonText(repeatReason(decision))).toContain("Gwammaja");
    }
  });
  it("tells the phone how to send a correction", () => {
    const decision = repeatDecision([match({ settlement_name: "Arewa" })], null);
    if (decision.ok) throw new Error("expected a refusal");
    expect(repeatRefusal(decision)).toContain("Gwammaja / Arewa");
    expect(repeatReasonText(repeatReason(decision))).toContain("Yes — I am correcting it");
  });
});

describe("the check on this device", () => {
  const saved = [
    { id: "w", ...base, settlement_name: "", created_at: "2027-01-01" },
    { id: "s", ...base, community_name: "Kurna", settlement_name: "Kurna Gabas", created_at: "2027-01-02" },
    { id: "old", ...base, year_of_microplanning: 2026, community_name: "Dogon Nama", settlement_name: "" },
  ];
  it("finds the same community, facility, year, campaign and type of MDA", () => {
    expect(localRepeatMatches([repeatUnit({ ...base, community_name: "Gwamaja", flhf_name: "Dala Primary Health Centre" })], saved)).toMatchObject([{ at: 0, id: "w", exact: false, blocked: false }]);
    expect(localRepeatMatches([repeatUnit({ ...base, community_name: "Kurna", settlement_name: "kurna gabas" })], saved)).toMatchObject([{ id: "s", exact: true }]);
  });
  it("does not find another year, type of MDA or settlement", () => {
    expect(localRepeatMatches([repeatUnit({ ...base, community_name: "Dogon Nama" })], saved)).toEqual([]);
    expect(localRepeatMatches([repeatUnit({ ...base, mda_type: "standard" })], saved)).toEqual([]);
    expect(localRepeatMatches([repeatUnit({ ...base, community_name: "Kurna", settlement_name: "Kurna Yamma" })], saved)).toEqual([]);
  });
  it("never matches an entry with itself when it is sent again", () => {
    expect(localRepeatMatches([repeatUnit({ ...base }, "w")], saved)).toEqual([]);
  });
});

it("a correction keeps what it left blank", () => {
  const merged = mergeCorrection({ id: "e1", community_name: "Gwammaja", estimated_total_population: 500, community_leader_name: "Malam Sani", notes: "first" }, { id: "new", estimated_total_population: 620, community_leader_name: "", notes: null, cdd_details: [] });
  expect(merged).toEqual({ id: "e1", community_name: "Gwammaja", estimated_total_population: 620, community_leader_name: "Malam Sani", notes: "first" });
});
