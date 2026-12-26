import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAuditWardCell, resolveAuditWard, type AuditWardFeature } from "./checklistWardEvidence";

const ward = (name = "Chamo", state = "Jigawa", lga = "Dutse"): AuditWardFeature => ({
  properties: { OBJECTID: 42, state, lga, ward: name, date: "2026-10-01" },
  geometry: { type: "Polygon", coordinates: [[[9, 12], [9.5, 12], [9.5, 12.5], [9, 12.5], [9, 12]]] },
});
afterEach(() => vi.unstubAllGlobals());
describe("Checklist verified ward evidence", () => {
  it("assigns a ward only by unique coordinate containment matching State/LGA", () => {
    expect(resolveAuditWard(12.25, 9.25, 10, "Jigawa", "Dutse", [ward()])).toMatchObject({ ward: "Chamo", status: "contained", featureId: "42", sourceDate: "2026-10-01" });
    expect(resolveAuditWard(12.25, 8.9, 10, "Jigawa", "Dutse", [ward()]).ward).toBeNull();
  });
  it("withholds conflicting or overlapping ward polygons", () => {
    expect(resolveAuditWard(12.25, 9.25, 10, "Kano", "Dala", [ward()])).toMatchObject({ ward: null, status: "reference-conflict" });
    expect(resolveAuditWard(12.25, 9.25, 10, "Jigawa", "Dutse", [ward(), ward("Other")])).toMatchObject({ ward: null, status: "reference-conflict" });
  });
  it("qualifies a GPS accuracy radius or tolerance that reaches the ward boundary", () => {
    expect(resolveAuditWard(12.25, 9.0001, 10, "Jigawa", "Dutse", [ward()]).status).toBe("boundary-uncertain");
    expect(resolveAuditWard(12.25, 9.25, 50000, "Jigawa", "Dutse", [ward()]).status).toBe("boundary-uncertain");
  });
  it("queries public coarse cells with unsimplified geometry and no exact GPS/staff data", async () => {
    const mock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: "FeatureCollection", features: [ward()] }) });
    vi.stubGlobal("fetch", mock);
    await fetchAuditWardCell(12.234567, 9.234567, new AbortController().signal);
    const url = new URL(mock.mock.calls[0]![0]);
    expect(url.searchParams.get("outFields")).toBe("OBJECTID,state,lga,ward,source,date");
    expect(url.searchParams.has("maxAllowableOffset")).toBe(false);
    expect(url.searchParams.has("geometryPrecision")).toBe(false);
    expect(url.toString()).not.toContain("234567");
  });
  it("rejects truncated reference responses rather than assigning a possibly wrong ward", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: "FeatureCollection", features: [ward()], exceededTransferLimit: true }) }));
    await expect(fetchAuditWardCell(12.25, 9.25, new AbortController().signal)).rejects.toThrow("Incomplete ward reference");
  });
});