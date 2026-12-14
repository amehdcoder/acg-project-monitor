import { describe, expect, it } from "vitest";
import {
  analyseChecklistLocations,
  finalizeChecklistLocationAudit,
  LOCATION_INTENT_VERDICT,
  outOfStateUpperTail,
  recordedChecklistAccuracy,
  type ChecklistLocationAuditInput,
} from "./checklistLocationAudit";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";

const box = (state: string, lga: string, west: number, south: number, east: number, north: number) => ({
  type: "Feature",
  properties: { state, lga },
  geometry: { type: "Polygon", coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] },
}) as unknown as AdminBoundary;

const lgas = [box("Kano", "Dala", 8, 12, 8.5, 12.5), box("Jigawa", "Dutse", 9, 12, 9.5, 12.5)];
const states = [box("Kano", "", 8, 12, 8.5, 12.5), box("Jigawa", "", 9, 12, 9.5, 12.5)];
const input = (id: string, lat = 12.25, lng = 9.25, accuracy: number | null = 10): ChecklistLocationAuditInput => ({
  id, sourceRecordId: `uuid-${id}`, lat, lng, accuracy,
  reportedState: "Kano", reportedLga: "Dala", reportedWard: "Gwammaja", reportedCommunity: "Kofar Arewa",
  monitor: "Amina Bello", supervisor: "Joseph Ameh", designation: "Independent Monitor",
  submitted: "2026-12-14T01:00:00Z",
});

describe("Checklist out-of-State location audit", () => {
  it("keeps absent or invalid device accuracy unknown rather than converting it to zero", () => {
    for (const missing of [null, undefined, "", " ", -1, Infinity, "invalid"]) expect(recordedChecklistAccuracy(missing)).toBeNull();
    expect(recordedChecklistAccuracy(0)).toBe(0);
    expect(recordedChecklistAccuracy("12")).toBe(12);
  });
  it("keeps points inside the reported State out of the findings and identifies the actual State/LGA", () => {
    const report = analyseChecklistLocations([
      { ...input("inside"), lat: 12.25, lng: 8.25 },
      input("outside"),
    ], lgas, states);
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]).toMatchObject({
      id: "outside", actualState: "Jigawa", actualLga: "Dutse",
      monitor: "Amina Bello", supervisor: "Joseph Ameh",
      reportedWard: "Gwammaja", reportedCommunity: "Kofar Arewa",
      verdict: "location-discrepancy-investigate", reportedStateResolved: true, actualAdminResolved: true,
      teamCaptureSpots: 2, teamOutsideCaptureSpots: 1,
    });
    expect(report.meta.inputCount).toBe(2);
    expect(report.findings[0].distanceToReportedStateM).toBeGreaterThan(50000);
  });

  it("accepts a mismatch within the reported accuracy radius plus boundary tolerance", () => {
    const [finding] = analyseChecklistLocations([
      { ...input("accuracy"), lng: 8.5004, accuracy: 100 },
    ], lgas, states).findings;
    expect(finding.verdict).toBe("accuracy-plausible");
    expect(finding.accuracyPlausible).toBe(true);
    expect(finding.explanation).toContain("100 m screening tolerance");
  });

  it("marks three high-accuracy distant capture spots as statistically unusual, never as proven dishonesty", () => {
    const report = analyseChecklistLocations([
      input("a"), input("b", 12.25, 9.26), input("c", 12.25, 9.27),
      ...Array.from({ length: 5 }, (_, index) => ({ ...input(`ok-${index}`), lat: 12.2, lng: 8.2 + index * 0.01 })),
    ], lgas, states);
    expect(report.findings).toHaveLength(3);
    expect(report.findings[0].verdict).toBe("repeated-investigate");
    expect(report.findings[0].teamOutsideCaptureSpots).toBe(3);
    expect(report.findings[0].teamCaptureSpots).toBe(8);
    expect(report.findings[0].pValue).toBeLessThan(0.01);
    expect(report.findings[0].explanation).toContain("not a conclusion about motive or honesty");
    expect(LOCATION_INTENT_VERDICT).toContain("not established by GPS evidence");
  });

  it("does not inflate repetition statistics with repeated records at one capture spot", () => {
    const report = analyseChecklistLocations([
      input("a"), input("b"), input("c"),
      ...Array.from({ length: 5 }, (_, index) => ({ ...input(`ok-${index}`), lat: 12.2, lng: 8.2 + index * 0.01 })),
    ], lgas, states);
    expect(report.findings).toHaveLength(3);
    expect(report.findings[0]).toMatchObject({
      verdict: "location-discrepancy-investigate", teamChecked: 8, teamOutsideState: 3,
      teamCaptureSpots: 6, teamOutsideCaptureSpots: 1,
    });
    expect(report.findings[0].pValue).toBeGreaterThan(0.01);
  });

  it("does not turn an unresolved reported State name into a verified mismatch or statistical denominator", () => {
    const report = analyseChecklistLocations([
      { ...input("misspelled"), reportedState: "Kanno" },
      { ...input("resolved-inside"), lat: 12.2, lng: 8.2 },
    ], lgas, states);
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]).toMatchObject({
      verdict: "source-geography-unresolved", reportedStateResolved: false,
      actualState: "Jigawa", teamChecked: 1, teamOutsideState: 0,
      teamCaptureSpots: 1, teamOutsideCaptureSpots: 0, pValue: 1,
    });
    expect(report.findings[0].explanation).toContain("not a verified State mismatch");
  });

  it("withholds an out-of-State finding when neither reported nor GPS geography can be resolved", () => {
    const report = analyseChecklistLocations([
      { ...input("unknown"), reportedState: "Kanno", lat: 20, lng: 20 },
    ], lgas, states);
    expect(report.findings).toHaveLength(0);
  });

  it("does not pool unnamed personnel into a fictional monitoring team", () => {
    const report = analyseChecklistLocations([input("a"), input("b", 12.25, 9.26), input("c", 12.25, 9.27)].map(row => ({ ...row, monitor: "", supervisor: "", accuracy: null })), lgas, states);
    expect(report.findings.every(f => f.teamOutsideCaptureSpots === 1 && f.verdict !== "repeated-investigate")).toBe(true);
  });

  it("excludes accuracy-plausible spots from the unexplained repetition count", () => {
    const report = analyseChecklistLocations([input("far"), input("near", 12.25, 8.5004, 100)], lgas, states);
    expect(report.findings.find(f => f.id === "far")?.teamOutsideCaptureSpots).toBe(1);
    expect(report.findings.find(f => f.id === "near")?.verdict).toBe("accuracy-plausible");
  });

  it("recommends investigation when recorded GPS uncertainty cannot reach the reported State", () => {
    const finding = analyseChecklistLocations([input("far")], lgas, states).findings[0];
    expect(finding.verdict).toBe("location-discrepancy-investigate");
    expect(finding.explanation).toContain("requires corroboration");
    expect(analyseChecklistLocations([input("unknown-accuracy", 12.25, 9.25, null)], lgas, states).findings[0].verdict).toBe("isolated-inconclusive");
  });

  it("groups identical capture spots as audit clusters without losing their source IDs", () => {
    const report = analyseChecklistLocations([input("a"), input("b")], lgas, states);
    expect(report.clusters).toHaveLength(1);
    expect(report.clusters[0]).toMatchObject({ count: 2, findingIds: ["a", "b"], actualState: "Jigawa" });
    expect(report.clusters[0].verdict).toBe("location-discrepancy-investigate");
  });

  it("computes an exact upper-tail screening probability and handles an empty event set", () => {
    expect(outOfStateUpperTail(0, 20)).toBe(1);
    expect(outOfStateUpperTail(1, 20)).toBeCloseTo(0.64151408, 6);
    expect(outOfStateUpperTail(2, 20)).toBeCloseTo(0.26416046, 6);
    expect(outOfStateUpperTail(3, 20)).toBeCloseTo(0.07548367, 6);
  });

  it("creates a repeatable SHA-256 input fingerprint independent of input order", async () => {
    const rows = [input("a"), input("b", 12.25, 9.26)];
    const first = await finalizeChecklistLocationAudit(analyseChecklistLocations(rows, lgas, states), rows);
    const reordered = [...rows].reverse();
    const second = await finalizeChecklistLocationAudit(analyseChecklistLocations(reordered, lgas, states), reordered);
    const changed = await finalizeChecklistLocationAudit(analyseChecklistLocations(rows, lgas, states), [rows[0], { ...rows[1], lng: 9.27 }]);
    expect(first.meta.evidenceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(second.meta.evidenceHash).toBe(first.meta.evidenceHash);
    expect(changed.meta.evidenceHash).not.toBe(first.meta.evidenceHash);
    expect(first.meta.hashAlgorithm).toBe("SHA-256");
  });
});
