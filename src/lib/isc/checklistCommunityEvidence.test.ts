import { describe, expect, it, vi } from "vitest";
import { communityQuery, fetchCommunityEvidence, resolveCommunityEvidence } from "./checklistCommunityEvidence";
const area = (id: number, name: string) => ({ type: "area", id: 3600000000 + id, tags: { name, place: "village" } });
const node = { type: "node", id: 42, lat: 12.2501, lon: 9.2501, timestamp: "2026-01-01T00:00:00Z", tags: { name: "Nearby village", place: "village" } };
describe("OSM community corroboration", () => {
  it("establishes mapped-area evidence with original source links, not certainty of attendance", () => {
    const result = resolveCommunityEvidence({ elements: [area(17, "Dankaraye"), node], osm3s: { timestamp_osm_base: "2026-12-14T00:00:00Z", timestamp_areas_base: "2026-12-13T00:00:00Z" } }, 12.25, 9.25, "Dankaraye");
    expect(result).toMatchObject({ status: "mapped-area", suggestedCommunity: "Dankaraye", grid3Agreement: "name-agrees", osmDataAt: "2026-12-14T00:00:00Z" });
    expect(result.candidates[0]!.sourceUrl).toBe("https://www.openstreetmap.org/relation/17");
    expect(result.osmAreaDataAt).toBe("2026-12-13T00:00:00Z");
    expect(result.candidates[1]!.distanceM).toBeGreaterThan(0);
  });
  it("never promotes nearest labels to a capture community", () => {
    expect(resolveCommunityEvidence({ elements: [node] }, 12.25, 9.25, "Nearby village")).toMatchObject({ status: "nearby-only", suggestedCommunity: null, grid3Agreement: "not-comparable" });
  });
  it("withholds overlapping mapped community names", () => {
    expect(resolveCommunityEvidence({ elements: [area(1, "A"), area(2, "B")] }, 12.25, 9.25, "A")).toMatchObject({ status: "ambiguous", suggestedCommunity: null });
  });
  it("reports conflicting registry names instead of overwriting the existing community", () => {
    expect(resolveCommunityEvidence({ elements: [area(1, "A")] }, 12.25, 9.25, "B").grid3Agreement).toBe("names-differ");
  });
  it("does not invent names from empty, invalid or distant references", () => {
    expect(resolveCommunityEvidence({ elements: [{ ...node, lat: 10 }, { type: "node", id: 2 }] }, 12.25, 9.25, "A")).toMatchObject({ status: "no-reference", suggestedCommunity: null });
  });
  it("rejects partial responses, invalid coordinates and truncated results", () => {
    expect(() => communityQuery(NaN, 8)).toThrow();
    expect(() => resolveCommunityEvidence({ elements: [], remark: "runtime error" }, 12, 9, null)).toThrow("incomplete");
    expect(() => resolveCommunityEvidence({ error: "blocked" }, 12, 9, null)).toThrow("rejected");
    expect(() => resolveCommunityEvidence({ elements: Array(100).fill(node) }, 12, 9, null)).toThrow("incomplete");
  });
  it("uses bounded manual requests and sends no identities", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ elements: [] }) });
    vi.stubGlobal("fetch", fetch);
    try {
      await fetchCommunityEvidence(12.25, 9.25, "Private registry name", new AbortController().signal);
      const body = fetch.mock.calls[0]![1].body.toString();
      expect(body).not.toContain("Private");
      expect(decodeURIComponent(body)).toContain("around:3000");
      expect(decodeURIComponent(body)).toContain("is_in(12.250000,9.250000)");
      await expect(fetchCommunityEvidence(12.25, 9.25, null, new AbortController().signal)).rejects.toThrow("cooling down");
    } finally { vi.unstubAllGlobals(); }
  });
});