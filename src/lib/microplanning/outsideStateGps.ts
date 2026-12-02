// Records whose best GPS (correction → community → settlement) lies outside
// the State they were recorded in, checked against bundled State boundaries.
import { entryPoint, geometryContains, normState, type HeatEntry } from "./heatmaps";

type Geom = { type: string; coordinates: unknown };
export interface StateShape { properties: { state: string }; geometry: Geom }

export interface OutsideStateRecord<T> {
  entry: T;
  lat: number;
  lng: number;
  recordedState: string;
  /** State that actually contains the GPS, or null when outside Nigeria's States. */
  foundState: string | null;
}

export function findOutsideStateRecords<T extends HeatEntry>(entries: readonly T[], states: readonly StateShape[]): OutsideStateRecord<T>[] {
  const byState = new Map<string, Geom[]>();
  for (const f of states) { const k = normState(f.properties.state); (byState.get(k) ?? byState.set(k, []).get(k)!).push(f.geometry); }
  const out: OutsideStateRecord<T>[] = [];
  for (const entry of entries) {
    if (!entry.state) continue;
    const shapes = byState.get(normState(entry.state));
    if (!shapes) continue; // unknown State name: cannot judge
    const p = entryPoint(entry);
    if (!p) continue;
    const [lat, lng] = p;
    if (shapes.some((g) => geometryContains(g, lat, lng))) continue;
    const found = states.find((f) => geometryContains(f.geometry, lat, lng));
    out.push({ entry, lat, lng, recordedState: String(entry.state).trim(), foundState: found ? String(found.properties.state).trim() : null });
  }
  return out;
}

/** Valid corrected coordinate pair, or null. */
export function parseCorrection(latText: string, lngText: string): [number, number] | null {
  if (!latText.trim() || !lngText.trim()) return null;
  const lat = Number(latText), lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}
