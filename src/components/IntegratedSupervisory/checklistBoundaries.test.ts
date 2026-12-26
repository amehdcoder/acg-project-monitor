import { afterEach, describe, expect, it, vi } from "vitest";
import { checklistLabelLevel, loadChecklistWards, WARD_QUERY_URL } from "./checklistBoundaries";

afterEach(() => vi.unstubAllGlobals());
describe("Checklist boundary layers", () => {
  it("changes State to LGA to ward names as users zoom", () => {
    expect(checklistLabelLevel(7)).toBe("state");
    expect(checklistLabelLevel(8)).toBe("lga");
    expect(checklistLabelLevel(10)).toBe("lga");
    expect(checklistLabelLevel(11)).toBe("ward");
  });
  it("fetches only public viewport geometry and shares ward requests across maps", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: "FeatureCollection", features: [] }) });
    vi.stubGlobal("fetch", fetcher);
    const box = { west: 8.101, east: 8.201, south: 12.101, north: 12.201 };
    await Promise.all([loadChecklistWards(box), loadChecklistWards(box)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const url = new URL(fetcher.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe(WARD_QUERY_URL);
    expect(url.searchParams.get("outFields")).toBe("ward,lga,state");
    expect(JSON.parse(url.searchParams.get("geometry")!).xmin).toBe(8.1);
    expect(url.searchParams.get("resultRecordCount")).toBe("1000");
  });
  it("paginates a transfer-limited ward response instead of silently losing boundaries", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ type: "FeatureCollection", features: [{ properties: { ward: "First" } }], exceededTransferLimit: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ type: "FeatureCollection", features: [{ properties: { ward: "Second" } }] }) });
    vi.stubGlobal("fetch", fetcher);
    const result = await loadChecklistWards({ west: 9, east: 9.2, south: 11, north: 11.2 });
    expect(result.features).toHaveLength(2);
    expect(new URL(fetcher.mock.calls[1]![0]).searchParams.get("resultOffset")).toBe("1000");
  });
  it("rejects provider errors rather than reporting missing wards as verified", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ error: { message: "Unavailable" } }) }));
    await expect(loadChecklistWards({ west: 10, east: 10.2, south: 10, north: 10.2 })).rejects.toThrow("could not be verified");
  });
});