// Planning heatmaps: per-State points for Accessibility, Security clearance,
// Terrain and Population density. Points use the corrected GPS (override →
// community → settlement) and are kept only when they fall inside the
// recorded State's boundary, so no community is drawn in the wrong place.

import { normalizeMicroplanChoice } from '../../../supabase/functions/_shared/microplanChoices';
export type HeatTheme = "accessibility" | "security" | "terrain" | "population" | "travel_time";

export interface HeatEntry {
  state?: string | null | undefined; lga?: string | null | undefined; ward?: string | null | undefined; community_name?: string | null | undefined;
  accessibility?: string | null | undefined; security_clearance?: string | null | undefined; terrain_type?: string | null | undefined;
  estimated_total_population?: number | null | undefined; number_of_households?: number | null | undefined;
  community_latitude?: number | null | undefined; community_longitude?: number | null | undefined;
  community_lat_override?: number | null | undefined; community_lng_override?: number | null | undefined;
  settlement_latitude?: number | null | undefined; settlement_longitude?: number | null | undefined;
  community_distance_to_flhf_km?: number | null | undefined; settlement_distance_to_flhf_km?: number | null | undefined;
}

export interface Category { key: string; label: string; color: string; weight: number }

// WHO-style palette: WHO blue, green, amber, orange, red, neutral grey.
export const WHO = { blue: "#1AA3E6", navy: "#0A22C9", green: "#0A22C9", amber: "#F5B800", orange: "#F28C28", red: "#E32B2B", grey: "#8A9BA8", teal: "#B5EAD9", brown: "#8C6D46", olive: "#A6DE5F" };

export const THEMES: Record<HeatTheme, { title: string; field: keyof HeatEntry | null; categories: Category[]; heatNote: string }> = {
  accessibility: {
    title: "Accessibility", field: "accessibility", heatNote: "Heat = concentration of hard-to-reach communities",
    categories: [
      { key: "accessible", label: "Accessible", color: "#0A22C9", weight: 0.1 },
      { key: "seasonal", label: "Seasonal", color: "#A6DE5F", weight: 0.5 },
      { key: "hard_to_reach", label: "Hard to reach", color: "#F5B800", weight: 0.8 },
      { key: "inaccessible", label: "Inaccessible", color: "#E32B2B", weight: 1 },
      { key: "unset", label: "Not recorded", color: "#C3C9CF", weight: 0 },
    ],
  },
  security: {
    title: "Security clearance", field: "security_clearance", heatNote: "Heat = concentration of insecure communities",
    categories: [
      { key: "cleared", label: "Cleared", color: "#16A34A", weight: 0.1 },
      { key: "partial", label: "Partially cleared", color: "#F5B800", weight: 0.6 },
      { key: "not_cleared", label: "Not cleared", color: "#E32B2B", weight: 1 },
      { key: "unknown", label: "Unknown", color: "#C3C9CF", weight: 0.35 },
    ],
  },
  terrain: {
    title: "Terrain types", field: "terrain_type", heatNote: "Heat = concentration of difficult terrain",
    categories: [
      { key: "flat", label: "Flat", color: "#C9D88A", weight: 0.1 },
      { key: "desert", label: "Desert", color: "#E8D29A", weight: 0.5 },
      { key: "hilly", label: "Hilly", color: "#B08B5B", weight: 0.6 },
      { key: "forest", label: "Forest", color: "#4E8F45", weight: 0.7 },
      { key: "riverine", label: "Riverine", color: "#4A90C8", weight: 0.8 },
      { key: "swampy", label: "Swampy", color: "#3FA7A0", weight: 0.9 },
      { key: "mountainous", label: "Mountainous", color: "#7B4A2E", weight: 1 },
      { key: "unset", label: "Not recorded", color: "#C3C9CF", weight: 0 },
    ],
  },
  population: {
    title: "Population density", field: null, heatNote: "Heat = population weight per community",
    categories: [
      { key: "p1", label: "< 500", color: "#B5EAD9", weight: 0.15 },
      { key: "p2", label: "500 – 1,999", color: "#1AA3E6", weight: 0.35 },
      { key: "p3", label: "2,000 – 4,999", color: WHO.blue, weight: 0.6 },
      { key: "p4", label: "5,000 – 9,999", color: WHO.orange, weight: 0.85 },
      { key: "p5", label: "10,000+", color: WHO.red, weight: 1 },
    ],
  },
  // ESPEN Geospatial Microplanner travel-time heatmap: walking time to the
  // FLHF, estimated from recorded distance at 5 km/h.
  travel_time: {
    title: "Travel time to FLHF", field: null, heatNote: "Heat = estimated walking time to the facility (5 km/h)",
    categories: [
      { key: "t1", label: "< 30 min", color: "#0A22C9", weight: 0.1 },
      { key: "t2", label: "30 – 59 min", color: "#1AA3E6", weight: 0.3 },
      { key: "t3", label: "1 – 2 h", color: "#A6DE5F", weight: 0.5 },
      { key: "t4", label: "2 – 3 h", color: "#F5B800", weight: 0.75 },
      { key: "t5", label: "3 – 5 h", color: "#E32B2B", weight: 0.9 },
      { key: "t6", label: "5 h +", color: "#8E0F14", weight: 1 },
      { key: "unset", label: "Distance not recorded", color: "#C3C9CF", weight: 0 },
    ],
  },
};

/** Walking minutes to the FLHF from recorded distance, or null when unmeasured. */
export function travelMinutes(e: HeatEntry): number | null {
  for (const v of [e.community_distance_to_flhf_km, e.settlement_distance_to_flhf_km]) {
    const km = v == null || (v as unknown) === "" ? NaN : Number(v);
    if (Number.isFinite(km) && km >= 0) return (km / 5) * 60;
  }
  return null;
}
export function travelBand(min: number | null): string {
  if (min == null) return "unset";
  return min < 30 ? "t1" : min < 60 ? "t2" : min < 120 ? "t3" : min < 180 ? "t4" : min < 300 ? "t5" : "t6";
}

// Continuous heat intensity: cool/low → hot/extreme, with no hard class blocks.
export const HEAT_GRADIENT = { 0: "#0A22C9", 0.18: "#1AA3E6", 0.38: "#B5EAD9", 0.58: "#A6DE5F", 0.76: "#F5B800", 0.9: "#E32B2B", 1: "#8E0F14" };

const num = (v: unknown) => (v == null || v === "" ? NaN : Number(v));
const inNigeria = (lat: number, lng: number) => lat >= 4 && lat <= 14 && lng >= 2.6 && lng <= 14.8;

/** Best available GPS for a community: manual correction first, then community, then settlement. */
export function entryPoint(e: HeatEntry): [number, number] | null {
  const pairs: [unknown, unknown][] = [
    [e.community_lat_override, e.community_lng_override],
    [e.community_latitude, e.community_longitude],
    [e.settlement_latitude, e.settlement_longitude],
  ];
  for (const [a, b] of pairs) {
    const lat = num(a), lng = num(b);
    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) && inNigeria(lat, lng)) return [lat, lng];
  }
  return null;
}

export function populationBand(pop: number): string {
  return pop >= 10000 ? "p5" : pop >= 5000 ? "p4" : pop >= 2000 ? "p3" : pop >= 500 ? "p2" : "p1";
}

export function categoryOf(e: HeatEntry, theme: HeatTheme): Category {
  const t = THEMES[theme];
  const fallback = t.categories.find((c) => c.key === "unset" || c.key === "unknown") ?? t.categories[0];
  if (theme === "population") return (t.categories.find((c) => c.key === populationBand(Number(e.estimated_total_population) || 0)) ?? fallback)!;
  if (theme === "travel_time") return (t.categories.find((c) => c.key === travelBand(travelMinutes(e))) ?? fallback)!;
  const field = t.field;
  let raw = field ? normalizeMicroplanChoice(field, e[field]) ?? '' : '';
  if (theme === "security" && !raw) raw = "unknown";
  return (t.categories.find((c) => c.key === raw) ?? fallback)!;
}

type Ring = number[][];
type Geom = { type: string; coordinates: unknown };
const geometryBounds = new WeakMap<Geom, [number, number, number, number]>();
function boundsOfGeometry(g: Geom) {
  const saved = geometryBounds.get(g);
  if (saved) return saved;
  const bounds: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      bounds[0] = Math.min(bounds[0], value[0]); bounds[1] = Math.min(bounds[1], value[1]);
      bounds[2] = Math.max(bounds[2], value[0]); bounds[3] = Math.max(bounds[3], value[1]);
    } else value.forEach(visit);
  };
  visit(g.coordinates);
  geometryBounds.set(g, bounds);
  return bounds;
}
function ringContains(ring: Ring, lng: number, lat: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if ((yi! > lat) !== (yj! > lat) && lng < ((xj! - xi!) * (lat - yi!)) / (yj! - yi!) + xi!) inside = !inside;
  }
  return inside;
}
export function geometryContains(g: Geom, lat: number, lng: number): boolean {
  const [west, south, east, north] = boundsOfGeometry(g);
  if (lng < west || lng > east || lat < south || lat > north) return false;
  const polys = g.type === "Polygon" ? [g.coordinates as Ring[]] : g.type === "MultiPolygon" ? (g.coordinates as Ring[][]) : [];
  return polys.some((rings) => rings.length > 0 && ringContains(rings[0]!, lng, lat) && !rings.slice(1).some((h) => ringContains(h, lng, lat)));
}

export const normState = (s: string | null | undefined) => String(s ?? "").trim().toUpperCase().replace(/\s+STATE$/, "").replace(/^FCT$|^ABUJA$|FEDERAL CAPITAL TERRITORY/, "FCT").replace(/^NASSARAWA$/, "NASARAWA");

export interface StatePoint { lat: number; lng: number; entry: HeatEntry }
export interface StateGroup { state: string; points: StatePoint[]; outside: number; noGps: number }

/** Group entries by recorded State; keep only GPS points inside that State's LGA polygons. */
export function groupByState(entries: HeatEntry[], lgaFeatures: { properties: { state: string }; geometry: Geom }[]): StateGroup[] {
  const byState = new Map<string, Geom[]>();
  for (const f of lgaFeatures) { const k = normState(f.properties.state); (byState.get(k) ?? byState.set(k, []).get(k)!).push(f.geometry); }
  const groups = new Map<string, StateGroup>();
  for (const e of entries) {
    if (!e.state) continue;
    const key = normState(e.state);
    const g = groups.get(key) ?? groups.set(key, { state: String(e.state).trim(), points: [], outside: 0, noGps: 0 }).get(key)!;
    const p = entryPoint(e);
    if (!p) { g.noGps++; continue; }
    const shapes = byState.get(key);
    if (shapes && !shapes.some((s) => geometryContains(s, p[0], p[1]))) { g.outside++; continue; }
    g.points.push({ lat: p[0], lng: p[1], entry: e });
  }
  return [...groups.values()].filter((g) => g.points.length || g.noGps || g.outside).sort((a, b) => b.points.length - a.points.length);
}

// ESPEN/Crosscut population density classes (pop/km²) and bivariate palette.
export const DENSITY_COLORS = ["#B5EAD9", "#1AA3E6", "#0A22C9"];
export const BIVARIATE = { low: ["#B5EAD9", "#A6DE5F", "#F5B800"], high: ["#1AA3E6", "#0A22C9", "#E32B2B"] };
/** 0 = reachable, 1 = seasonal / hard to reach, 2 = inaccessible, null = not recorded. */
export function accessClass(e: HeatEntry): 0 | 1 | 2 | null {
  const k = categoryOf(e, "accessibility").key;
  return k === "accessible" ? 0 : k === "seasonal" || k === "hard_to_reach" ? 1 : k === "inaccessible" ? 2 : null;
}
