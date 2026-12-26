import type { EyeReportRow } from "./definition";
import { normEyeGps, type EyeGps } from "./gps";
import { boundaryAt, type BoundaryFeature } from "./mapModel";

/** Working thresholds for judging a reporting GPS fix. Shown on the dashboard beside the results. */
export const GPS_QUALITY = {
  excellentM: 10, goodM: 30, fairM: 100,
  /** A fix further than this (beyond its own error radius) from the facility's usual position is flagged. */
  awayM: 1000,
  /** Fixes needed before a facility's usual reporting position is estimated. */
  minFixesForReference: 3,
  /** Days after the reporting day beyond which a fix counts as retrospective. */
  lateDays: 3,
} as const;

export type AccuracyBand = "excellent" | "good" | "fair" | "poor";
export type PlaceCheck = "match" | "border" | "lga-mismatch" | "state-mismatch" | "outside" | "unreported" | "unchecked";
export type TimingCheck = "same-day" | "late" | "retrospective" | "before";
export type GpsGrade = "good" | "review" | "poor" | "missing";

export const ACCURACY_LABEL: Record<AccuracyBand, string> = {
  excellent: `Excellent (≤ ${GPS_QUALITY.excellentM} m)`, good: `Good (≤ ${GPS_QUALITY.goodM} m)`,
  fair: `Fair (≤ ${GPS_QUALITY.fairM} m)`, poor: `Poor (> ${GPS_QUALITY.fairM} m)`,
};
export const PLACE_LABEL: Record<PlaceCheck, string> = {
  match: "Inside the reported LGA", border: "Within GPS error of the reported LGA", "lga-mismatch": "Different LGA, same State",
  "state-mismatch": "Different State", outside: "Outside Nigeria's boundaries", unreported: "No State/LGA on the report", unchecked: "Boundaries not loaded",
};
export const TIMING_LABEL: Record<TimingCheck, string> = {
  "same-day": "Captured on the reporting day", late: `Captured 1–${GPS_QUALITY.lateDays} days later`,
  retrospective: `Captured more than ${GPS_QUALITY.lateDays} days later`, before: "Captured before the reporting day",
};
export const GRADE_LABEL: Record<GpsGrade, string> = { good: "Reliable", review: "Needs review", poor: "Unreliable", missing: "No GPS" };

export interface GpsReportQuality {
  id: string; facility: string; facilityKey: string; date: string; state: string | null; lga: string | null;
  gps: EyeGps | null; band: AccuracyBand | null; place: PlaceCheck | null; timing: TimingCheck | null;
  resolvedState: string | null; resolvedLga: string | null;
  /** Metres from the facility's usual reporting position; null when that position cannot be estimated. */
  distanceM: number | null; away: boolean; reusedCapture: boolean; sharedWithOtherFacility: boolean;
  grade: GpsGrade; reasons: string[];
}
export interface GpsFacilityQuality {
  key: string; facility: string; reports: number; withGps: number; reliable: number; flagged: number;
  medianAccuracyM: number | null; spreadM: number | null; lastFix: string | null;
  reference: { lat: number; lng: number } | null;
}
export interface GpsMonthQuality { month: string; reports: number; withGps: number; reliable: number }
export interface GpsQualitySummary {
  total: number; withGps: number; completeness: number | null; reliableShare: number | null;
  medianAccuracyM: number | null; p90AccuracyM: number | null; boundariesChecked: boolean;
  bands: Record<AccuracyBand, number>; places: Record<PlaceCheck, number>; timings: Record<TimingCheck, number>; grades: Record<GpsGrade, number>;
  away: number; reusedCapture: number; sharedWithOtherFacility: number;
  reports: GpsReportQuality[]; flagged: GpsReportQuality[]; facilities: GpsFacilityQuality[]; months: GpsMonthQuality[];
}

const R = 6371008.8;
const rad = (d: number) => d * Math.PI / 180;
export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function quantile(values: number[], q: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y), pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}
export function accuracyBand(accuracy: number): AccuracyBand {
  return accuracy <= GPS_QUALITY.excellentM ? "excellent" : accuracy <= GPS_QUALITY.goodM ? "good" : accuracy <= GPS_QUALITY.fairM ? "fair" : "poor";
}
const name = (v: string | null | undefined) => (v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Reports are dated in Nigerian local time (UTC+1, no daylight saving). */
const lagosDate = (iso: string) => new Date(Date.parse(iso) + 3600_000).toISOString().slice(0, 10);
export function timingCheck(capturedAt: string, reportDate: string): TimingCheck {
  const gap = Math.round((Date.parse(`${lagosDate(capturedAt)}T00:00:00Z`) - Date.parse(`${reportDate}T00:00:00Z`)) / 86_400_000);
  return gap < 0 ? "before" : gap === 0 ? "same-day" : gap <= GPS_QUALITY.lateDays ? "late" : "retrospective";
}
function offset(gps: EyeGps, bearing: number, metres: number) {
  const dLat = metres * Math.cos(bearing) / 111_320, dLng = metres * Math.sin(bearing) / (111_320 * Math.max(0.1, Math.cos(rad(gps.lat))));
  return { lat: gps.lat + dLat, lng: gps.lng + dLng };
}
export function placeCheck(gps: EyeGps, state: string | null, lga: string | null, features: BoundaryFeature[] | null) {
  if (!features) return { place: "unchecked" as PlaceCheck, resolvedState: null, resolvedLga: null };
  const hit = boundaryAt(gps.lat, gps.lng, features);
  const resolvedState = hit?.properties.state ?? null, resolvedLga = hit?.properties.lga ?? null;
  if (!hit) return { place: "outside" as PlaceCheck, resolvedState, resolvedLga };
  if (!name(state) || !name(lga)) return { place: "unreported" as PlaceCheck, resolvedState, resolvedLga };
  const same = (f?: BoundaryFeature) => !!f && name(f.properties.state) === name(state) && name(f.properties.lga) === name(lga);
  if (same(hit)) return { place: "match" as PlaceCheck, resolvedState, resolvedLga };
  // A fix beside a boundary can fall on the wrong side by less than its own error radius.
  if (gps.accuracy > 0) for (let i = 0; i < 8; i++) {
    const p = offset(gps, i * Math.PI / 4, gps.accuracy);
    if (same(boundaryAt(p.lat, p.lng, features))) return { place: "border" as PlaceCheck, resolvedState, resolvedLga };
  }
  return { place: (name(resolvedState) === name(state) ? "lga-mismatch" : "state-mismatch") as PlaceCheck, resolvedState, resolvedLga };
}

const facilityKeyOf = (r: EyeReportRow) => r.facility_id || `name:${name(r.facility_name)}|${name(r.state)}|${name(r.lga)}`;
const empty = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** Quality of the GPS evidence attached to daily facility reports. Pass `null` boundaries while they load. */
export function analyseGpsQuality(rows: EyeReportRow[], features: BoundaryFeature[] | null): GpsQualitySummary {
  const fixes = rows.map((r) => ({ r, gps: normEyeGps(r.gps), key: facilityKeyOf(r) }));
  // Usual reporting position per facility: median of its own usable fixes.
  const byFacility = new Map<string, typeof fixes>();
  for (const f of fixes) { const list = byFacility.get(f.key); if (list) list.push(f); else byFacility.set(f.key, [f]); }
  const reference = new Map<string, { lat: number; lng: number }>();
  for (const [key, list] of byFacility) {
    const located = list.filter((f) => f.gps).map((f) => f.gps!);
    const usable = located.filter((g) => g.accuracy <= GPS_QUALITY.fairM);
    const basis = usable.length >= GPS_QUALITY.minFixesForReference ? usable : located;
    if (basis.length >= GPS_QUALITY.minFixesForReference)
      reference.set(key, { lat: quantile(basis.map((g) => g.lat), 0.5)!, lng: quantile(basis.map((g) => g.lng), 0.5)! });
  }
  const captures = new Map<string, number>(), coordFacilities = new Map<string, Set<string>>();
  for (const f of fixes) {
    if (!f.gps) continue;
    const coord = `${f.gps.lat.toFixed(6)},${f.gps.lng.toFixed(6)}`, capture = `${coord}@${f.gps.captured_at}`;
    captures.set(capture, (captures.get(capture) ?? 0) + 1);
    const set = coordFacilities.get(coord); if (set) set.add(f.key); else coordFacilities.set(coord, new Set([f.key]));
  }

  const bands = empty(["excellent", "good", "fair", "poor"] as const);
  const places = empty(["match", "border", "lga-mismatch", "state-mismatch", "outside", "unreported", "unchecked"] as const);
  const timings = empty(["same-day", "late", "retrospective", "before"] as const);
  const grades = empty(["good", "review", "poor", "missing"] as const);
  let away = 0, reused = 0, shared = 0;
  const reports: GpsReportQuality[] = fixes.map(({ r, gps, key }) => {
    const base = { id: r.id, facility: r.facility_name, facilityKey: key, date: r.report_date, state: r.state, lga: r.lga };
    if (!gps) {
      grades.missing++;
      return { ...base, gps: null, band: null, place: null, timing: null, resolvedState: null, resolvedLga: null, distanceM: null, away: false, reusedCapture: false, sharedWithOtherFacility: false, grade: "missing", reasons: ["No GPS location was captured"] };
    }
    const band = accuracyBand(gps.accuracy), where = placeCheck(gps, r.state, r.lga, features), timing = timingCheck(gps.captured_at, r.report_date);
    const ref = reference.get(key), distanceM = ref ? haversineM(gps, ref) : null;
    const isAway = distanceM !== null && distanceM - gps.accuracy > GPS_QUALITY.awayM;
    const coord = `${gps.lat.toFixed(6)},${gps.lng.toFixed(6)}`;
    const reusedCapture = (captures.get(`${coord}@${gps.captured_at}`) ?? 0) > 1;
    const sharedWithOtherFacility = (coordFacilities.get(coord)?.size ?? 0) > 1;
    bands[band]++; places[where.place]++; timings[timing]++;
    if (isAway) away++; if (reusedCapture) reused++; if (sharedWithOtherFacility) shared++;
    const severe: string[] = [], minor: string[] = [];
    if (where.place === "outside") severe.push("Falls outside Nigeria's State and LGA boundaries");
    if (where.place === "state-mismatch") severe.push(`Falls in ${where.resolvedLga}, ${where.resolvedState}, not ${r.state}`);
    if (band === "poor") severe.push(`Low precision (± ${Math.round(gps.accuracy)} m)`);
    if (isAway) severe.push(`${(distanceM! / 1000).toFixed(1)} km from this facility's usual reporting position`);
    if (sharedWithOtherFacility) severe.push("Identical coordinates also reported for another facility");
    if (where.place === "lga-mismatch") minor.push(`Falls in ${where.resolvedLga} LGA, not ${r.lga}`);
    if (band === "fair") minor.push(`Moderate precision (± ${Math.round(gps.accuracy)} m)`);
    if (timing === "retrospective") minor.push("Captured well after the reporting day");
    if (timing === "before") minor.push("Captured before the reporting day");
    if (reusedCapture) minor.push("Same capture attached to more than one report");
    const grade: GpsGrade = severe.length ? "poor" : minor.length ? "review" : "good";
    grades[grade]++;
    return { ...base, gps, band, ...where, timing, distanceM, away: isAway, reusedCapture, sharedWithOtherFacility, grade, reasons: [...severe, ...minor] };
  });

  const byKey = new Map<string, GpsReportQuality[]>();
  for (const q of reports) { const list = byKey.get(q.facilityKey); if (list) list.push(q); else byKey.set(q.facilityKey, [q]); }
  const facilities: GpsFacilityQuality[] = [...byKey].map(([key, list]) => {
    const located = list.filter((q) => q.gps);
    const distances = located.map((q) => q.distanceM).filter((d): d is number => d !== null);
    return {
      key, facility: list[0]!.facility, reports: list.length, withGps: located.length,
      reliable: list.filter((q) => q.grade === "good").length, flagged: list.filter((q) => q.grade === "review" || q.grade === "poor").length,
      medianAccuracyM: quantile(located.map((q) => q.gps!.accuracy), 0.5), spreadM: distances.length ? Math.max(...distances) : null,
      lastFix: located.reduce<string | null>((last, q) => (!last || q.gps!.captured_at > last ? q.gps!.captured_at : last), null),
      reference: reference.get(key) ?? null,
    };
  }).sort((a, b) => (b.reports - b.reliable) - (a.reports - a.reliable) || b.reports - a.reports || a.facility.localeCompare(b.facility));

  const monthMap = new Map<string, GpsMonthQuality>();
  for (const q of reports) {
    const month = q.date.slice(0, 7);
    const m = monthMap.get(month) ?? { month, reports: 0, withGps: 0, reliable: 0 };
    m.reports++; if (q.gps) m.withGps++; if (q.grade === "good") m.reliable++;
    monthMap.set(month, m);
  }
  const accuracies = reports.filter((q) => q.gps).map((q) => q.gps!.accuracy);
  const withGps = accuracies.length, total = reports.length;
  const rank: Record<GpsGrade, number> = { poor: 0, review: 1, missing: 2, good: 3 };
  return {
    total, withGps, completeness: total ? withGps / total * 100 : null, reliableShare: total ? grades.good / total * 100 : null,
    medianAccuracyM: quantile(accuracies, 0.5), p90AccuracyM: quantile(accuracies, 0.9), boundariesChecked: !!features,
    bands, places, timings, grades, away, reusedCapture: reused, sharedWithOtherFacility: shared, reports,
    flagged: reports.filter((q) => q.grade === "poor" || q.grade === "review").sort((a, b) => rank[a.grade] - rank[b.grade] || b.date.localeCompare(a.date)),
    facilities, months: [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)),
  };
}
