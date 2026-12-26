import { describe, expect, it } from "vitest";
import { accuracyBand, analyseGpsQuality, haversineM, placeCheck, timingCheck } from "../gpsQuality";
import { eyeGpsRequired } from "../gps";
import type { BoundaryFeature } from "../mapModel";
import type { EyeReportRow } from "../definition";

const square = (state: string, lga: string, x0: number, x1: number): BoundaryFeature => ({ type: "Feature", properties: { state, lga }, geometry: { type: "Polygon", coordinates: [[[x0, 11], [x1, 11], [x1, 12], [x0, 12], [x0, 11]]] } });
const features = [square("Jigawa", "Dutse", 9, 10), square("Jigawa", "Kiyawa", 10, 11), square("Kano", "Wudil", 8, 9)];
const fix = (lat: number, lng: number, accuracy = 8, captured_at = "2026-11-02T09:00:00Z") => ({ lat, lng, accuracy, captured_at });
const row = (id: string, gps: unknown, over: Partial<EyeReportRow> = {}) => ({ id, project_id: "p", facility_id: "f1", facility_name: "Dutse General", state: "Jigawa", lga: "Dutse", report_date: "2026-11-02", gps, ...over } as EyeReportRow);

describe("mandatory reporting GPS", () => {
  it("is required on every new report", () => { expect(eyeGpsRequired({ isNew: true, savedGps: null })).toBe(true); });
  it("stays required when editing a report that already has GPS", () => { expect(eyeGpsRequired({ isNew: false, savedGps: fix(11.5, 9.5) })).toBe(true); });
  it("does not force a location onto a report saved before GPS existed", () => { expect(eyeGpsRequired({ isNew: false, savedGps: null })).toBe(false); });
});

describe("GPS quality checks", () => {
  it("bands precision at 10, 30 and 100 metres", () => {
    expect([10, 10.1, 30, 31, 100, 101].map(accuracyBand)).toEqual(["excellent", "good", "good", "fair", "fair", "poor"]);
  });
  it("compares capture time with the reporting day in Nigerian time", () => {
    expect(timingCheck("2026-11-02T23:30:00Z", "2026-11-03")).toBe("same-day");
    expect(timingCheck("2026-11-04T08:00:00Z", "2026-11-02")).toBe("late");
    expect(timingCheck("2026-11-09T08:00:00Z", "2026-11-02")).toBe("retrospective");
    expect(timingCheck("2026-11-01T08:00:00Z", "2026-11-02")).toBe("before");
  });
  it("checks the fix against the reported State and LGA", () => {
    expect(placeCheck(fix(11.5, 9.5), "Jigawa", "Dutse", features).place).toBe("match");
    expect(placeCheck(fix(11.5, 10.5), "Jigawa", "Dutse", features).place).toBe("lga-mismatch");
    expect(placeCheck(fix(11.5, 8.5), "Jigawa", "Dutse", features).place).toBe("state-mismatch");
    expect(placeCheck(fix(5, 5), "Jigawa", "Dutse", features).place).toBe("outside");
    expect(placeCheck(fix(11.5, 9.5), null, null, features).place).toBe("unreported");
    expect(placeCheck(fix(11.5, 9.5), "Jigawa", "Dutse", null).place).toBe("unchecked");
  });
  it("does not penalise a fix within its own error radius of the reported LGA", () => {
    expect(placeCheck(fix(11.5, 10.0002, 60), "Jigawa", "Dutse", features).place).toBe("border");
    expect(placeCheck(fix(11.5, 10.0002, 5), "Jigawa", "Dutse", features).place).toBe("lga-mismatch");
  });
  it("measures distance on the ground", () => { expect(haversineM({ lat: 11, lng: 9 }, { lat: 12, lng: 9 })).toBeGreaterThan(110_000); });

  it("grades reports and never invents a location for reports without GPS", () => {
    const q = analyseGpsQuality([
      row("a", fix(11.5, 9.5)), row("b", fix(11.5001, 9.5001), { report_date: "2026-11-03" }), row("c", fix(11.4999, 9.4999), { report_date: "2026-11-04" }),
      row("far", fix(11.7, 9.8, 8, "2026-11-05T09:00:00Z"), { report_date: "2026-11-05" }),
      row("vague", fix(11.5, 9.5002, 250, "2026-11-06T09:00:00Z"), { report_date: "2026-11-06" }),
      row("none", null, { report_date: "2026-10-01" }),
    ], features);
    const by = Object.fromEntries(q.reports.map((r) => [r.id, r]));
    expect(by["a"]!.grade).toBe("good");
    expect(by["far"]!.grade).toBe("poor"); expect(by["far"]!.away).toBe(true);
    expect(by["vague"]!.grade).toBe("poor"); expect(by["vague"]!.band).toBe("poor");
    expect(by["none"]!.grade).toBe("missing"); expect(by["none"]!.gps).toBeNull();
    expect(q.total).toBe(6); expect(q.withGps).toBe(5);
    expect(Math.round(q.completeness!)).toBe(83);
    expect(q.grades).toMatchObject({ missing: 1, poor: 2 });
    expect(q.flagged.map((r) => r.id)).not.toContain("none");
    expect(q.months.map((m) => m.month)).toEqual(["2026-10", "2026-11"]);
    expect(q.facilities[0]!.reports).toBe(6);
  });
  it("needs three fixes before judging distance from a facility's usual position", () => {
    const q = analyseGpsQuality([row("a", fix(11.5, 9.5)), row("b", fix(11.9, 9.9, 8, "2026-11-03T09:00:00Z"), { report_date: "2026-11-03" })], features);
    expect(q.reports.every((r) => r.distanceM === null && !r.away)).toBe(true);
    expect(q.facilities[0]!.spreadM).toBeNull();
  });
  it("flags copied coordinates and reused captures", () => {
    const q = analyseGpsQuality([
      row("a", fix(11.5, 9.5)), row("b", fix(11.5, 9.5), { facility_id: "f2", facility_name: "Other clinic" }),
      row("c", fix(11.6, 9.6), { facility_id: "f3", facility_name: "Third" }), row("d", fix(11.6, 9.6), { facility_id: "f3", facility_name: "Third", report_date: "2026-11-01" }),
    ], features);
    const by = Object.fromEntries(q.reports.map((r) => [r.id, r]));
    expect(by["a"]!.sharedWithOtherFacility).toBe(true); expect(by["a"]!.grade).toBe("poor");
    expect(by["c"]!.reusedCapture).toBe(true); expect(by["c"]!.sharedWithOtherFacility).toBe(false); expect(by["c"]!.grade).toBe("review");
  });
  it("still grades precision and timing while boundaries are loading", () => {
    const q = analyseGpsQuality([row("a", fix(11.5, 9.5))], null);
    expect(q.boundariesChecked).toBe(false); expect(q.reports[0]!.grade).toBe("good");
  });
});
