import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyseChecklistLocations, enrichChecklistLocationAudit, type ChecklistLocationAuditInput } from "./checklistLocationAudit";
import { fetchAuditWardCell } from "./checklistWardEvidence";
import { nearestGrid3Settlement } from "./grid3Nearest";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";

vi.mock("./grid3Nearest", () => ({ nearestGrid3Settlement: vi.fn() }));
vi.mock("./checklistWardEvidence", async (original) => ({ ...await original<typeof import("./checklistWardEvidence")>(), fetchAuditWardCell: vi.fn() }));
const polygon = { type: "Polygon", coordinates: [[[9, 12], [9.5, 12], [9.5, 12.5], [9, 12.5], [9, 12]]] } as const;
const actual = { properties: { state: "Jigawa", lga: "Taura" }, geometry: polygon } as unknown as AdminBoundary;
const reported = { properties: { state: "Kano" }, geometry: { type: "Polygon", coordinates: [[[8, 12], [8.5, 12], [8.5, 12.5], [8, 12.5], [8, 12]]] } } as unknown as AdminBoundary;
const input: ChecklistLocationAuditInput = { id: "a", sourceRecordId: "uuid-a", lat: 12.25, lng: 9.25, accuracy: 12, reportedState: "Kano", reportedLga: "Dala", reportedWard: "Gwammaja", reportedCommunity: "Reported", monitor: "Amina", supervisor: "" };
const report = () => analyseChecklistLocations([input], [actual], [reported]);
beforeEach(() => {
  vi.mocked(fetchAuditWardCell).mockReset().mockResolvedValue([{ properties: { OBJECTID: 42, state: "Jigawa", lga: "Taura", ward: "Polygon ward" }, geometry: polygon as never }]);
  vi.mocked(nearestGrid3Settlement).mockReset().mockResolvedValue({ state: "Jigawa", lga: "Taura", ward: "Registry ward", settlement: "Nearby village", lat: 12.251, lng: 9.251, distanceM: 156 });
});
describe("Checklist location evidence enrichment", () => {
  it("keeps polygon ward and nearest settlement registry ward separate", async () => {
    const enriched = await enrichChecklistLocationAudit(report());
    expect(enriched.findings[0]).toMatchObject({ actualWard: "Polygon ward", registryWard: "Registry ward", actualCommunity: "Nearby village", wardEvidence: { status: "contained", featureId: "42" } });
  });
  it("retains the audit on provider failure without using a nearby settlement as a confirmed ward", async () => {
    vi.mocked(fetchAuditWardCell).mockRejectedValue(new Error("offline"));
    const enriched = await enrichChecklistLocationAudit(report());
    expect(enriched.findings[0]).toMatchObject({ actualWard: null, registryWard: "Registry ward", wardEvidence: { status: "unavailable" }, verdict: "location-discrepancy-investigate" });
  });
  it("does not borrow a community name from another boundary-derived State or LGA", async () => {
    vi.mocked(nearestGrid3Settlement).mockResolvedValue({ state: "Kano", lga: "Dala", ward: "Other", settlement: "Wrong village", lat: 12.25, lng: 9.25, distanceM: 0 });
    expect((await enrichChecklistLocationAudit(report())).findings[0]!.actualCommunity).toBeNull();
  });
});