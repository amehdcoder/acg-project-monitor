import { describe, expect, it } from "vitest";
import { analyseChecklistLocations, finalizeChecklistLocationAudit, type ChecklistLocationAuditInput } from "./checklistLocationAudit";
import { buildChecklistLocationAuditCsv } from "./checklistLocationAuditExport";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { resolveCommunityEvidence } from "./checklistCommunityEvidence";

const box = (state: string, lga: string, west: number, east: number) => ({
  type: "Feature",
  properties: { state, lga },
  geometry: { type: "Polygon", coordinates: [[[west, 12], [east, 12], [east, 12.5], [west, 12.5], [west, 12]]] },
}) as unknown as AdminBoundary;
const lgas = [box("Kano", "Dala", 8, 8.5), box("Jigawa", "Dutse", 9, 9.5)];
const states = [box("Kano", "", 8, 8.5), box("Jigawa", "", 9, 9.5)];
const row = (index: number): ChecklistLocationAuditInput => ({
  id: `community:${1000 + index}`, sourceRecordId: `uuid-${1000 + index}`, lat: 12.25, lng: 9.2 + index * 0.001, accuracy: 8,
  reportedState: "Kano", reportedLga: "Dala", reportedWard: "Gwammaja", reportedCommunity: "Kofar Arewa",
  monitor: index === 0 ? "=HYPERLINK(\"https://invalid.example\")" : "Amina Bello",
  supervisor: "Joseph Ameh", designation: "Independent Monitor", submitted: "2026-12-14T01:00:00Z",
});

describe("Checklist location-audit evidence CSV", () => {
  it("exports every finding with exact reproducible inputs, provenance and limitations", async () => {
    const inputs = Array.from({ length: 13 }, (_, index) => row(index));
    const report = await finalizeChecklistLocationAudit(analyseChecklistLocations(inputs, lgas, states), inputs);
    const csv = buildChecklistLocationAuditCsv(report);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(14);
    expect(csv).toContain('"community:1000"');
    expect(csv).toContain('"community:1012"');
    expect(csv).toContain('"uuid-1000"');
    expect(csv).toContain('"uuid-1012"');
    expect(csv).toContain('"12.250000","9.200000"');
    expect(csv).toContain('"2026-12-14T01:00:00Z"');
    expect(csv).toContain(report.meta.evidenceHash!);
    expect(csv).toContain("OSGOF · OCHA COD-AB v01");
    expect(csv).toContain("not a measured team error rate");
    expect(csv).toContain("not established by GPS evidence");
    expect(csv).toContain('"\'=HYPERLINK');
    expect(csv).not.toContain('"=HYPERLINK');
  });

  it("keeps an empty audit header-only rather than inventing a finding", () => {
    const report = analyseChecklistLocations([], lgas, states);
    const csv = buildChecklistLocationAuditCsv(report);
    expect(csv.split("\r\n")).toHaveLength(1);
    expect(csv).toContain("Source submission ID");
  });
  it("exports completed OSM checks and marks unchecked findings without upgrading verdicts", () => {
    const report = analyseChecklistLocations([row(0), row(1)], lgas, states);
    report.findings[0]!.communityEvidence = resolveCommunityEvidence({ elements: [{ type: "area", id: 3600000042, tags: { place: "village", name: "Evidence village" } }] }, 12.25, 9.2, null);
    const csv = buildChecklistLocationAuditCsv(report);
    expect(csv).toContain('"Evidence village"');
    expect(csv).toContain("https://www.openstreetmap.org/relation/42");
    expect(csv).toContain('"Not requested"');
    expect(csv).toContain("not the device uncertainty radius");
    expect(csv).toContain(report.findings[0]!.verdictLabel);
    expect(csv).toContain(report.findings[0]!.evidenceBasis);
    expect(csv).toContain(report.findings[0]!.recommendedAction);
    expect(csv).toContain("Team pattern");
  });
});
