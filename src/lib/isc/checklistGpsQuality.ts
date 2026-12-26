import { geometryContains, normState } from "@/lib/microplanning/heatmaps";
import { normLga } from "@/lib/microplanning/gpsQuality";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";

/**
 * Checklist GPS quality: tests each community visit and household GPS against
 * official State/LGA polygons, flags points shared by several records, swapped
 * coordinates and poor device accuracy. Pure, so the figures can be tested.
 */
export type GpsSource = "community" | "household";
export type GpsFlag = "outside_nigeria" | "other_state" | "other_lga" | "swapped" | "same_point" | "low_accuracy" | "unverified_lga";
export const GPS_FLAG_ORDER: GpsFlag[] = ["outside_nigeria", "other_state", "other_lga", "swapped", "same_point", "low_accuracy", "unverified_lga"];
export const LOW_ACCURACY_M = 50;
/** ~1 m: points closer than this are treated as the same captured spot. */
export const SAME_POINT_DECIMALS = 5;

export interface GpsInput {
  id: string; source: GpsSource; name: string; state: string; lga: string; ward: string;
  collector: string; date: string; gps: unknown;
  /** Community visits only: who recorded it and the Kobo started/concluded timestamps. */
  collectorRole?: string | undefined; started?: string | undefined; concluded?: string | undefined;
}
export interface GpsQualityRow extends Omit<GpsInput, "gps"> {
  lat: number; lng: number; accuracy: number | null; flags: GpsFlag[]; primary: GpsFlag;
  foundState: string | null; foundLga: string | null; samePointCount: number;
}
export interface SamePointGroup { lat: number; lng: number; count: number; source: GpsSource; names: string[]; collectors: string[]; lgas: string[] }
export interface SharedCommunityPoint {
  lat: number; lng: number; visits: number;
  communities: { name: string; state: string; lga: string; ward: string; visits: number; records: SharedVisitRecord[] }[];
}
export interface SharedVisitRecord { id: string; collector: string; role: string; started: string; concluded: string }
/** Separate repeated visits to one community from distinct communities sharing a capture point. */
export function sharedCommunityPoints(inputs: readonly GpsInput[]): SharedCommunityPoint[] {
  const points = new Map<string, SharedCommunityPoint & { identities: Map<string, SharedCommunityPoint["communities"][number]> }>();
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  for (const input of inputs) {
    if (input.source !== "community" || !input.name.trim() || input.name === "Community visit") continue;
    const gps = parseGps(input.gps);
    if (!gps) continue;
    const key = `${gps.lat.toFixed(SAME_POINT_DECIMALS)}|${gps.lng.toFixed(SAME_POINT_DECIMALS)}`;
    const point = points.get(key) ?? { lat: gps.lat, lng: gps.lng, visits: 0, communities: [], identities: new Map() };
    points.set(key, point);
    point.visits++;
    const identity = [input.state, input.lga, input.ward, input.name].map(norm).join("|");
    const community = point.identities.get(identity);
    const record: SharedVisitRecord = { id: input.id, collector: input.collector || "—", role: input.collectorRole || "", started: input.started || "", concluded: input.concluded || "" };
    if (community) { community.visits++; community.records.push(record); }
    else point.identities.set(identity, { name: input.name.trim(), state: input.state, lga: input.lga, ward: input.ward, visits: 1, records: [record] });
  }
  return [...points.values()].filter((p) => p.identities.size > 1).map(({ identities, ...point }) => ({
    ...point, communities: [...identities.values()].sort((a, b) => a.name.localeCompare(b.name)),
  })).sort((a, b) => b.communities.length - a.communities.length || b.visits - a.visits);
}
export interface GpsQualitySummary {
  records: number; withGps: number; missing: number; clean: number; score: number;
  counts: Record<GpsFlag, number>; rows: GpsQualityRow[]; samePoints: SamePointGroup[];
  collectors: { collector: string; checked: number; flagged: number; rate: number }[];
}

export function parseGps(v: unknown): { lat: number; lng: number; accuracy: number | null } | null {
  if (v == null || v === "") return null;
  let lat: number, lng: number, acc: number | null = null;
  if (Array.isArray(v)) { lat = Number(v[0]); lng = Number(v[1]); }
  else if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    lat = Number(o["lat"] ?? o["latitude"]); lng = Number(o["long"] ?? o["lon"] ?? o["lng"] ?? o["longitude"]);
    acc = o["accuracy"] == null ? null : Number(o["accuracy"]);
  } else {
    const p = String(v).trim().split(/[\s,]+/).map(Number);
    if (p.length < 2) return null;
    lat = p[0]!; lng = p[1]!; acc = (p.length >= 4 ? p[3] : null)!;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, accuracy: acc != null && Number.isFinite(acc) && acc >= 0 ? acc : null };
}

export function analyseChecklistGps(inputs: readonly GpsInput[], lgas: readonly AdminBoundary[]): GpsQualitySummary {
  const cache = new Map<string, AdminBoundary | null>();
  const locate = (lat: number, lng: number) => {
    const k = `${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (!cache.has(k)) cache.set(k, lgas.find((f) => geometryContains(f.geometry as never, lat, lng)) ?? null);
    return cache.get(k)!;
  };
  const known = new Set(lgas.map((f) => `${normState(f.properties.state)}|${normLga(f.properties.lga)}`));
  const counts = Object.fromEntries(GPS_FLAG_ORDER.map((f) => [f, 0])) as Record<GpsFlag, number>;
  const parsed: (GpsInput & { lat: number; lng: number; accuracy: number | null })[] = [];
  let missing = 0;
  for (const i of inputs) { const g = parseGps(i.gps); if (!g) { missing++; continue; } parsed.push({ ...i, ...g }); }

  const groups = new Map<string, typeof parsed>();
  for (const p of parsed) {
    const k = `${p.source}|${p.lat.toFixed(SAME_POINT_DECIMALS)}|${p.lng.toFixed(SAME_POINT_DECIMALS)}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(p);
  }
  const groupSize = (p: (typeof parsed)[number]) => groups.get(`${p.source}|${p.lat.toFixed(SAME_POINT_DECIMALS)}|${p.lng.toFixed(SAME_POINT_DECIMALS)}`)!.length;

  const rows: GpsQualityRow[] = [];
  const byCollector = new Map<string, { checked: number; flagged: number }>();
  let clean = 0;
  for (const p of parsed) {
    const flags: GpsFlag[] = [];
    const found = locate(p.lat, p.lng);
    const st = normState(p.state), lg = normLga(p.lga);
    const lgaKnown = known.has(`${st}|${lg}`);
    if (!found) {
      const swap = locate(p.lng, p.lat);
      flags.push(swap && (!st || normState(swap.properties.state) === st) ? "swapped" : "outside_nigeria");
    } else if (st && normState(found.properties.state) !== st) flags.push("other_state");
    else if (lg && lgaKnown && normLga(found.properties.lga) !== lg) flags.push("other_lga");
    else if (lg && !lgaKnown) flags.push("unverified_lga");
    const same = groupSize(p);
    if (same > 1) flags.push("same_point");
    if (p.accuracy != null && p.accuracy > LOW_ACCURACY_M) flags.push("low_accuracy");
    flags.sort((a, b) => GPS_FLAG_ORDER.indexOf(a) - GPS_FLAG_ORDER.indexOf(b));
    for (const f of flags) counts[f]++;
    const who = p.collector || "Not recorded";
    const c = byCollector.get(who) ?? byCollector.set(who, { checked: 0, flagged: 0 }).get(who)!;
    c.checked++;
    const real = flags.filter((f) => f !== "unverified_lga");
    if (real.length) c.flagged++; else clean++;
    if (flags.length) {
      const { gps: _g, ...rest } = p as GpsInput & { lat: number; lng: number; accuracy: number | null };
      rows.push({ ...rest, flags, primary: flags[0]!, foundState: found?.properties.state ?? null, foundLga: found?.properties.lga ?? null, samePointCount: same });
    }
  }
  rows.sort((a, b) => GPS_FLAG_ORDER.indexOf(a.primary) - GPS_FLAG_ORDER.indexOf(b.primary) || b.samePointCount - a.samePointCount);
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const samePoints = [...groups.values()].filter((g) => g.length > 1).map((g) => ({
    lat: g[0]!.lat, lng: g[0]!.lng, count: g.length, source: g[0]!.source,
    names: uniq(g.map((x) => x.name)), collectors: uniq(g.map((x) => x.collector)), lgas: uniq(g.map((x) => x.lga)),
  })).sort((a, b) => b.count - a.count);
  const collectors = [...byCollector.entries()].map(([collector, v]) => ({ collector, ...v, rate: v.checked ? Math.round((v.flagged / v.checked) * 1000) / 10 : 0 }))
    .filter((c) => c.flagged > 0).sort((a, b) => b.flagged - a.flagged);
  return {
    records: inputs.length, withGps: parsed.length, missing, clean,
    score: inputs.length ? Math.round((clean / inputs.length) * 1000) / 10 : 0,
    counts, rows, samePoints, collectors,
  };
}
