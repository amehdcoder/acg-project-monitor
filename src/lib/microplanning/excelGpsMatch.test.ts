import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGrid3GpsReferences, getGrid3StateNames, type Grid3GpsReference } from "@/lib/grid3NigeriaData";
import { loadNigeriaAdminBoundaries, type AdminBoundary } from "./nigeriaAdminBoundaries";
import { applyGpsChoices, candidateChoice, confirmedPoint, gpsTargets, rankGpsCandidates, reviewExcelGps, uniqueGeoMatch, type GpsTarget } from "./excelGpsMatch";

vi.mock("@/lib/grid3NigeriaData", () => ({ getGrid3GpsReferences: vi.fn(), getGrid3StateNames: vi.fn() }));
vi.mock("./nigeriaAdminBoundaries", async importOriginal => ({ ...await importOriginal<typeof import("./nigeriaAdminBoundaries")>(), loadNigeriaAdminBoundaries: vi.fn() }));

const boundary: AdminBoundary = { type: "Feature", properties: { state: "Kano", lga: "Ungogo", pcode: "x", state_pcode: "s", center_lat: 11.5, center_lon: 7.5 }, geometry: { type: "Polygon", coordinates: [[[7, 11], [8, 11], [8, 12], [7, 12], [7, 11]]] } };
const ref = (patch: Partial<Grid3GpsReference> = {}): Grid3GpsReference => ({ id: "village-1", state: "Kano", lga: "Ungogo", ward: "Ward I", kind: "settlement", name: "Gidan Yusuf", latitude: 11.5, longitude: 7.5, ...patch });
const target: GpsTarget = { key: "2:community", rowNumber: 2, slot: "community", name: "Gidan Yusuf", state: "Kano", lga: "Ungogo", ward: "Ward I", status: "unmatched", candidates: [] };
const row = (data = {}): { rowNumber: number; data: Record<string, unknown> } => ({ rowNumber: 2, data: { state: "Kano", lga: "Ungogo", ward: "Ward I", community_name: "Gidan Yusuf", ...data } });
beforeEach(() => {
  vi.mocked(getGrid3StateNames).mockResolvedValue(["Kano"]);
  vi.mocked(getGrid3GpsReferences).mockResolvedValue([ref()]);
  vi.mocked(loadNigeriaAdminBoundaries).mockResolvedValue({ states: { type: "FeatureCollection", features: [] }, lgas: { type: "FeatureCollection", features: [boundary] } });
});

describe("reviewed Excel GRID3 GPS", () => {
  it("selects a unique same-ward exact reference as confident", async () => {
    const result = await reviewExcelGps([row()], () => {});
    expect(result.targets[0]!.status).toBe("confident");
    expect(candidateChoice(result.targets[0]!.candidates[0]!)).toMatchObject({ latitude: 11.5, longitude: 7.5 });
  });
  it("fuzzy-matches spelling noise without silently approving a weak match", () => {
    const candidates = rankGpsCandidates({ ...target, name: "Gidan Yusif" }, [ref()], [boundary]);
    expect(candidates[0]!.name).toBe("Gidan Yusuf");
    expect(candidates[0]!.score).toBeGreaterThan(0.55);
    expect(candidates[0]!.score).toBeLessThan(0.88);
  });
  it("keeps identical names at different GPS ambiguous", async () => {
    vi.mocked(getGrid3GpsReferences).mockResolvedValue([ref(), ref({ id: "village-2", latitude: 11.6 })]);
    const result = await reviewExcelGps([row()], () => {});
    expect(result.targets[0]!.status).toBe("review");
    expect(result.targets[0]!.candidates).toHaveLength(2);
  });
  it("never replaces a missing facility with settlement coordinates", () => {
    expect(rankGpsCandidates({ ...target, slot: "flhf" }, [ref()], [boundary])).toEqual([]);
    const facility = ref({ id: "hf", kind: "facility", name: "Gidan Yusuf Primary Health Centre" });
    expect(rankGpsCandidates({ ...target, slot: "flhf", name: "Gidan Yusuf PHC" }, [facility], [boundary])[0]!.score).toBe(1);
  });
  it("never searches another State or LGA, or accepts GPS outside the LGA", () => {
    const wrong = [ref({ state: "Jigawa" }), ref({ lga: "Dala" }), ref({ longitude: 8.1 })];
    expect(rankGpsCandidates(target, wrong, [boundary])).toEqual([]);
    expect(confirmedPoint(target, 11.5, 8.1, [boundary])).toBe(false);
    expect(confirmedPoint(target, 11.5, 7.5, [boundary])).toBe(true);
  });
  it("keeps numbered wards separate and LGA-only matches for review", async () => {
    expect(uniqueGeoMatch("Ward I", ["Ward I", "Ward II"])).toBe("Ward I");
    vi.mocked(getGrid3GpsReferences).mockResolvedValue([ref({ ward: "Ward II" })]);
    const result = await reviewExcelGps([row()], () => {});
    expect(result.targets[0]!.status).toBe("review");
    expect(result.targets[0]!.candidates[0]!.scope).toBe("lga");
  });
  it("does not merge directional or numbered settlements", () => {
    expect(rankGpsCandidates({ ...target, name: "Gidan Yusuf East" }, [ref({ name: "Gidan Yusuf West" })], [boundary])).toEqual([]);
    expect(rankGpsCandidates({ ...target, name: "Gidan Yusuf 1" }, [ref({ name: "Gidan Yusuf 2" })], [boundary])).toEqual([]);
  });
  it("leaves unavailable or unmatched places unresolved without centroid substitutes", async () => {
    vi.mocked(getGrid3GpsReferences).mockResolvedValue([]);
    const result = await reviewExcelGps([row()], () => {});
    expect(result.targets[0]).toMatchObject({ status: "unmatched", candidates: [] });
    expect(result.targets[0]!.point).toBeUndefined();
    expect(applyGpsChoices(row().data, 2, result.targets, {})).not.toHaveProperty("community_latitude");
  });
  it("preserves existing GPS and does not create unnamed settlement slots", async () => {
    const data = row({ community_latitude: 11.6, community_longitude: 7.6 });
    const result = await reviewExcelGps([data], () => {});
    expect(result.targets).toHaveLength(1);
    expect(result.targets[0]!.status).toBe("existing");
    expect(applyGpsChoices(data.data, 2, result.targets, { "2:community": { latitude: 11.5, longitude: 7.5, source: "test" } })["community_latitude"]).toBe(11.6);
  });
  it("retains valid staff corrections instead of replacing them", () => {
    const targets = gpsTargets([row({ community_latitude: 11.6, community_longitude: 8.1, community_lat_override: 11.7, community_lng_override: 7.7 })]);
    expect(targets[0]!.point).toEqual([11.7, 7.7]);
  });
  it("applies only reviewed row/slot selections and records provenance", () => {
    const data = row({ notes: "Original note", flhf_name: "Clinic", settlement_name: "Hamlet", estimated_total_population: 120 }).data;
    const targets = gpsTargets([{ rowNumber: 2, data }]);
    const output = applyGpsChoices(data, 2, targets, { "2:community": { latitude: 11.5, longitude: 7.5, source: "GRID3 settlement: Gidan Yusuf" }, "3:flhf": { latitude: 11.6, longitude: 7.6, source: "test" } });
    expect(output["community_latitude"]).toBe(11.5);
    expect(output).not.toHaveProperty("flhf_latitude");
    expect(output).not.toHaveProperty("settlement_latitude");
    expect(output["estimated_total_population"]).toBe(120);
    expect(output["notes"]).toContain("Original note\n[GPS reference review]");
    expect(output["notes"]).toContain("GRID3 settlement: Gidan Yusuf");
    expect(data).not.toHaveProperty("community_latitude");
  });
  it("checks every named community, settlement and facility", () => {
    expect(gpsTargets([row({ settlement_name: "Hamlet", flhf_name: "Clinic" })]).map(t => t.slot)).toEqual(["community", "settlement", "flhf"]);
  });
  it("updates an invalid correction so it cannot mask the reviewed GPS", () => {
    const data = row({ community_lat_override: 11.5, community_lng_override: 8.1 }).data;
    const output = applyGpsChoices(data, 2, [target], { "2:community": { latitude: 11.5, longitude: 7.5, source: "Manually confirmed GPS" } });
    expect(output["community_lat_override"]).toBe(11.5);
    expect(output["community_lng_override"]).toBe(7.5);
    expect(output["community_longitude"]).toBe(7.5);
  });
  it("does not apply partial, NaN or zero coordinates", () => {
    expect(confirmedPoint(target, 0, 0, [boundary])).toBe(false);
    expect(confirmedPoint(target, NaN, 7.5, [boundary])).toBe(false);
    expect(confirmedPoint(target, 11.5, undefined, [boundary])).toBe(false);
  });
  it("cancels work when the upload review closes", async () => {
    const abort = new AbortController(); abort.abort();
    await expect(reviewExcelGps([row()], () => {}, abort.signal)).rejects.toThrow();
  });
});