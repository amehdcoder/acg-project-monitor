import { getGrid3GpsReferences, getGrid3StateNames, type Grid3GpsReference } from "@/lib/grid3NigeriaData";
import { facilitySimilarity, normName, similarity as editSimilarity } from "./settlementResolver";
import { similarity as tokenSimilarity } from "./excelImportMatch";
import { adminStateKey, loadNigeriaAdminBoundaries, type AdminBoundary } from "./nigeriaAdminBoundaries";
import { geometryContains } from "./heatmaps";

export type GpsSlot = "community" | "settlement" | "flhf";
export interface GpsUploadRow { rowNumber: number; data: Record<string, unknown> }
export interface GpsCandidate extends Grid3GpsReference { score: number; scope: "ward" | "lga" }
export interface GpsTarget {
  key: string; rowNumber: number; slot: GpsSlot; name: string;
  state: string; lga: string; ward: string;
  status: "existing" | "confident" | "review" | "unmatched";
  candidates: GpsCandidate[];
  point?: [number, number] | undefined;
}
export interface GpsChoice { latitude: number; longitude: number; source: string }
export interface GpsReview { targets: GpsTarget[]; boundaries: AdminBoundary[] }
export const GPS_MATCH_THRESHOLD = 0.88;
export const GPS_MATCH_MARGIN = 0.08;

export function validGps(lat: unknown, lng: unknown): lat is number {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= 2 && lat <= 15 && lng >= 2 && lng <= 15.5;
}

// Unlike generic dropdown normalisation, numbered wards remain distinct.
export const gpsGeoKey = (name: string) => normName(name).replace(/\b(state|lga|local government area|ward)\b/g, "").replace(/\s+/g, " ").trim();

export function uniqueGeoMatch(name: string, options: string[]): string | null {
  const key = gpsGeoKey(name);
  if (!key) return null;
  const exact = options.filter(s => gpsGeoKey(s) === key);
  if (exact.length) return exact[0]!;
  const ranked = options.map(value => ({ value, score: editSimilarity(key, gpsGeoKey(value)) })).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  return best && best.score >= GPS_MATCH_THRESHOLD && best.score - (ranked[1]?.score ?? 0) >= GPS_MATCH_MARGIN ? best.value : null;
}

export function targetBoundary(state: string, lga: string, boundaries: AdminBoundary[]): AdminBoundary | undefined {
  const statePool = boundaries.filter(b => adminStateKey(b.properties.state) === adminStateKey(state));
  const name = uniqueGeoMatch(lga, statePool.map(b => b.properties.lga ?? ""));
  return name ? statePool.find(b => b.properties.lga === name) : undefined;
}

export function confirmedPoint(target: Pick<GpsTarget, "state" | "lga">, lat: unknown, lng: unknown, boundaries: AdminBoundary[]): boolean {
  if (!validGps(lat, lng) || typeof lng !== "number") return false;
  const boundary = targetBoundary(target.state, target.lga, boundaries);
  return Boolean(boundary && geometryContains(boundary.geometry, lat, lng));
}

function nameScore(name: string, ref: Grid3GpsReference): number {
  const a = normName(name), b = normName(ref.name);
  // Do not collapse East/West, numbered hamlets, or similarly named A/B places.
  const qualifiers = (s: string) => s.split(" ").filter(t => /^(north|south|east|west|upper|lower|new|old|[0-9]+|[a-d])$/.test(t)).sort().join("|");
  if (qualifiers(a) !== qualifiers(b)) return 0;
  return ref.kind === "facility" ? facilitySimilarity(name, ref.name) : Math.max(editSimilarity(a, b), tokenSimilarity(a, b) * 0.98);
}

/** Pure candidate ranking, confined to one LGA and the correct reference layer. */
export function rankGpsCandidates(target: Pick<GpsTarget, "name" | "slot" | "state" | "lga" | "ward">, references: Grid3GpsReference[], boundaries: AdminBoundary[]): GpsCandidate[] {
  const kind = target.slot === "flhf" ? "facility" : "settlement";
  const statePool = references.filter(r => adminStateKey(r.state) === adminStateKey(target.state) && r.kind === kind);
  const lga = uniqueGeoMatch(target.lga, Array.from(new Set(statePool.map(r => r.lga))));
  if (!lga) return [];
  const pool = statePool.filter(r => r.lga === lga);
  const ward = uniqueGeoMatch(target.ward, Array.from(new Set(pool.map(r => r.ward))));
  const boundary = targetBoundary(target.state, target.lga, boundaries);
  if (!boundary) return [];
  const seen = new Set<string>();
  const candidates: GpsCandidate[] = [];
  for (const r of pool) {
    if (!validGps(r.latitude, r.longitude) || typeof r.longitude !== "number" || !geometryContains(boundary.geometry, r.latitude, r.longitude)) continue;
    const score = nameScore(target.name, r);
    if (score < 0.55) continue;
    const key = `${normName(r.name)}|${r.latitude}|${r.longitude}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ ...r, score, scope: ward && r.ward === ward ? "ward" : "lga" });
  }
  return candidates.sort((a, b) => Number(b.scope === "ward") - Number(a.scope === "ward") || b.score - a.score).slice(0, 5);
}

export function gpsTargets(rows: GpsUploadRow[]): GpsTarget[] {
  return rows.flatMap(row => (["community", "settlement", "flhf"] as const).flatMap(slot => {
    const name = String(row.data[`${slot}_name`] ?? "").trim();
    if (!name) return [];
    const overrideLat = row.data[`${slot}_lat_override`], overrideLng = row.data[`${slot}_lng_override`];
    const hasOverride = validGps(overrideLat, overrideLng);
    const lat = hasOverride ? overrideLat : row.data[`${slot}_latitude`], lng = hasOverride ? overrideLng : row.data[`${slot}_longitude`];
    const existing = validGps(lat, lng) && typeof lng === "number";
    return [{ key: `${row.rowNumber}:${slot}`, rowNumber: row.rowNumber, slot, name,
      state: String(row.data["state"] ?? ""), lga: String(row.data["lga"] ?? ""), ward: String(row.data["ward"] ?? ""),
      status: existing ? "existing" as const : "unmatched" as const, candidates: [],
      point: existing ? [lat as number, lng] as [number, number] : undefined }];
  }));
}

export async function reviewExcelGps(rows: GpsUploadRow[], onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<GpsReview> {
  const [admin, states] = await Promise.all([loadNigeriaAdminBoundaries(), getGrid3StateNames()]);
  const targets = gpsTargets(rows);
  const referenceLoads = new Map<string, Promise<Grid3GpsReference[]>>();
  const matched = new Map<string, GpsCandidate[]>();
  for (let i = 0; i < targets.length; i++) {
    signal?.throwIfAborted();
    const t = targets[i];
    const state = states.find(s => adminStateKey(s) === adminStateKey(t!.state)) ?? uniqueGeoMatch(t!.state, states);
    if (state) t!.state = state;
    if (t!.status === "existing" && t!.point && !confirmedPoint(t!, t!.point[0], t!.point[1], admin.lgas.features)) { t!.status = "unmatched"; t!.point = undefined!; }
    if (t!.status !== "existing" && state) {
      if (!referenceLoads.has(state)) referenceLoads.set(state, getGrid3GpsReferences(state));
      const references = await referenceLoads.get(state);
      const key = [state, t!.lga, t!.ward, t!.slot === "flhf" ? "facility" : "settlement", normName(t!.name)].join("|");
      if (!matched.has(key)) matched.set(key, rankGpsCandidates(t!, references ?? [], admin.lgas.features));
      t!.candidates = matched.get(key) ?? [];
      const best = t!.candidates[0];
      const rival = Math.max(0, ...t!.candidates.slice(1).filter(c => c.scope === best?.scope).map(c => c.score));
      t!.status = best ? best.scope === "ward" && best.score >= GPS_MATCH_THRESHOLD && best.score - rival >= GPS_MATCH_MARGIN ? "confident" : "review" : "unmatched";
    }
    onProgress(i + 1, targets.length);
    if (i % 20 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { targets, boundaries: admin.lgas.features };
}

export function candidateChoice(c: GpsCandidate): GpsChoice | null {
  return validGps(c.latitude, c.longitude) && typeof c.longitude === "number" ? { latitude: c.latitude, longitude: c.longitude, source: `GRID3 ${c.kind}: ${c.name} (${c.ward}, ${c.lga}); similarity ${Math.round(c.score * 100)}%` } : null;
}

export function applyGpsChoices(data: Record<string, unknown>, rowNumber: number, targets: GpsTarget[], choices: Record<string, GpsChoice>): Record<string, unknown> {
  const patch = { ...data };
  const audit: string[] = [];
  for (const t of targets.filter(t => t.rowNumber === rowNumber && t.status !== "existing")) {
    const choice = choices[t.key];
    if (!choice || !validGps(choice.latitude, choice.longitude)) continue;
    patch[`${t.slot}_latitude`] = choice.latitude;
    patch[`${t.slot}_longitude`] = choice.longitude;
    if (data[`${t.slot}_lat_override`] != null || data[`${t.slot}_lng_override`] != null) {
      patch[`${t.slot}_lat_override`] = choice.latitude;
      patch[`${t.slot}_lng_override`] = choice.longitude;
    }
    const original = data[`${t.slot}_latitude`] != null || data[`${t.slot}_longitude`] != null ? `; previous GPS ${data[`${t.slot}_latitude`] ?? "missing"}, ${data[`${t.slot}_longitude`] ?? "missing"}` : "";
    audit.push(`${t.slot}: ${choice.source}; GPS ${choice.latitude}, ${choice.longitude}${original}`);
  }
  if (audit.length) patch["notes"] = [data["notes"], `[GPS reference review] ${audit.join(" | ")}`].filter(Boolean).join("\n");
  return patch;
}