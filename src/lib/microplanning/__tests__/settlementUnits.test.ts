import { describe, it, expect } from "vitest";
import { countSettlementUnits, summarizeSettlementUnits } from "../settlementUnits";
const b = { state: "Kano", lga: "Gwale", ward: "W1", flhf_name: "PHC A" };
describe("countSettlementUnits", () => {
  it("adds unique settlements to communities without settlements", () => {
    const r = countSettlementUnits([
      { ...b, community_name: "Alpha", settlement_name: "S1" },
      { ...b, community_name: "Alpha", settlement_name: "s1 " },
      { ...b, community_name: "Alpha", settlement_name: "S2" },
      { ...b, community_name: "Beta", settlement_name: null },
      { ...b, community_name: "Gamma", settlement_name: "" },
    ]);
    expect(r).toEqual({ uniqueSettlements: 2, communitiesWithoutSettlements: 2, communities: 3, total: 4 });
  });
  it("does not count a community whose parent row also has settlements", () => {
    const r = countSettlementUnits([
      { ...b, community_name: "Alpha", settlement_name: null },
      { ...b, community_name: "Alpha", settlement_name: "S1" },
    ]);
    expect(r.total).toBe(1);
  });
  it("keeps same-named settlements in different communities separate", () => {
    const r = countSettlementUnits([
      { ...b, community_name: "Alpha", settlement_name: "Sabon Gari" },
      { ...b, community_name: "Beta", settlement_name: "Sabon Gari" },
    ]);
    expect(r.uniqueSettlements).toBe(2);
  });
  it("counts explicitly named settlements even when the community has the same name", () => {
    const r = countSettlementUnits([
      { ...b, community_name: "Alpha", settlement_name: "Alpha" },
      { ...b, community_name: "Alpha", settlement_name: "S2" },
    ]);
    expect(r.uniqueSettlements).toBe(2);
    expect(r.total).toBe(2);
  });
  it("separates identical names across FLHFs and projects", () => {
    const row = { ...b, community_name: "Alpha", settlement_name: "S1", project_id: "p1" };
    expect(countSettlementUnits([row, { ...row, flhf_name: "PHC B" }, { ...row, project_id: "p2" }]).total).toBe(3);
  });
  it("reconciles parent, repeated, unnamed and unique records without inflating GPS coverage", () => {
    const gps = { community_latitude: 12, community_longitude: 8 };
    const r = summarizeSettlementUnits([
      { ...b, community_name: "Alpha", ...gps },
      { ...b, community_name: "Alpha", settlement_name: "S1", ...gps },
      { ...b, community_name: "Alpha", settlement_name: "s1 ", ...gps },
      { ...b, community_name: "Beta" },
      { ...b },
    ]);
    expect(r.records).toBe(5);
    expect(r.total).toBe(2);
    expect(r.supportingRecords).toBe(1);
    expect(r.repeatedUnitRecords).toBe(1);
    expect(r.unnamedRecords).toBe(1);
    expect(r.geotaggedRecords).toBe(3);
    expect(r.geotaggedUnits).toBe(1);
    expect(r.unitsWithoutGps).toBe(1);
    expect(r.geotaggedPct).toBe(50);
    expect(r.total + r.supportingRecords + r.repeatedUnitRecords + r.unnamedRecords).toBe(r.records);
  });
  it("uses settlement GPS and never borrows parent or facility GPS for nested settlements", () => {
    const nested = { ...b, community_name: "Alpha", extra_metadata: { ame_microplan: { kind: "settlement" } }, community_latitude: 12, community_longitude: 8 };
    const r = summarizeSettlementUnits([
      { ...nested, settlement_name: "S1", settlement_latitude: 12.1, settlement_longitude: 8.1 },
      { ...nested, settlement_name: "S2" },
    ]);
    expect(r.geotaggedUnits).toBe(1);
    expect(r.geotaggedRecords).toBe(1);
  });
  it("validates GPS, respects corrections, and distinguishes shared coordinates from places", () => {
    const r = summarizeSettlementUnits([
      { ...b, community_name: "A", community_latitude: 0, community_longitude: 8 },
      { ...b, community_name: "B", community_latitude: 0, community_longitude: 0 },
      { ...b, community_name: "C", community_latitude: 999, community_longitude: 8 },
      { ...b, community_name: "D", community_latitude: NaN, community_longitude: 8 },
      { ...b, community_name: "E", community_lat_override: 0, community_lng_override: 8 },
    ]);
    expect(r.geotaggedUnits).toBe(2);
    expect(r.uniqueGpsPositions).toBe(1);
    expect(r.unitsWithoutGps).toBe(3);
  });
  it("counts each filtered place once even when a later repeat supplies the GPS", () => {
    const rows = [
      { ...b, community_name: "A", settlement_name: "S1" },
      { ...b, community_name: "A", settlement_name: "S1", settlement_latitude: 12, settlement_longitude: 8 },
      { ...b, community_name: "B" },
    ];
    const r = summarizeSettlementUnits(rows.filter(row => row.community_name === "A"));
    expect(r.total).toBe(1);
    expect(r.geotaggedUnits).toBe(1);
    expect(r.geotaggedPct).toBe(100);
  });
});
