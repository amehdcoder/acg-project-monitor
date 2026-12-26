import { geometryContains } from "@/lib/microplanning/heatmaps";
import { kmToPolygon, normLga } from "@/lib/microplanning/gpsQuality";
import { adminStateKey } from "@/lib/microplanning/nigeriaAdminBoundaries";

export const AUDIT_WARD_QUERY_URL = "https://services3.arcgis.com/BU6Aadhn6tbBEdyk/arcgis/rest/services/GRID3_NGA_operational_wards_v4_0/FeatureServer/0/query";
export const AUDIT_WARD_REFERENCE_URL = "https://data.humdata.org/dataset/grid3-nga-operational-wards-v4-0";
export interface AuditWardFeature {
  properties: { OBJECTID?: number | undefined; state: string; lga: string; ward: string; source?: string | undefined; date?: string | undefined };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
}
export interface WardEvidence {
  ward: string | null;
  status: "contained" | "boundary-uncertain" | "reference-conflict" | "unavailable";
  featureId: string;
  sourceDate: string;
  retrievedAt: string;
  boundaryDistanceM: number | null;
}
export const unavailableWardEvidence = (): WardEvidence => ({ ward: null, status: "unavailable", featureId: "", sourceDate: "", retrievedAt: "", boundaryDistanceM: null });

/** Exact local containment of unsimplified public polygons; never geocode a staff record. */
export function resolveAuditWard(lat: number, lng: number, accuracy: number | null, state: string | null, lga: string | null, features: AuditWardFeature[]): WardEvidence {
  const hits = features.filter(f => geometryContains(f.geometry as never, lat, lng));
  if (!hits.length) return unavailableWardEvidence();
  if (hits.length !== 1 || !state || !lga || adminStateKey(hits[0]!.properties.state) !== adminStateKey(state) || normLga(hits[0]!.properties.lga) !== normLga(lga)) {
    return { ...unavailableWardEvidence(), status: "reference-conflict" };
  }
  const hit = hits[0];
  if (!hit!.properties.ward?.trim()) return unavailableWardEvidence();
  const boundaryDistanceM = Math.round(kmToPolygon(hit!.geometry, lat, lng) * 1000);
  // 100 m is an explicit screening tolerance, not certified polygon accuracy.
  return { ward: hit!.properties.ward, status: boundaryDistanceM <= (accuracy ?? 0) + 100 ? "boundary-uncertain" : "contained", featureId: String(hit!.properties.OBJECTID ?? ""), sourceDate: hit!.properties.date ?? "", retrievedAt: "", boundaryDistanceM };
}

/** Coarse public 0.1-degree cells only; no exact GPS, names or submissions leave the app. */
export async function fetchAuditWardCell(lat: number, lng: number, signal: AbortSignal): Promise<AuditWardFeature[]> {
  const xmin = Math.floor(lng * 10) / 10, ymin = Math.floor(lat * 10) / 10;
  const geometry = JSON.stringify({ xmin, ymin, xmax: xmin + 0.1, ymax: ymin + 0.1, spatialReference: { wkid: 4326 } });
  const query = new URLSearchParams({ where: "1=1", geometry, geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "OBJECTID,state,lga,ward,source,date", returnGeometry: "true", outSR: "4326", resultRecordCount: "2000", f: "geojson" });
  // No geometry precision/offset: simplified display polygons are not audit evidence.
  const response = await fetch(`${AUDIT_WARD_QUERY_URL}?${query}`, { signal });
  if (!response.ok) throw new Error("Ward reference unavailable");
  const data = await response.json();
  if (data.error || data.type !== "FeatureCollection" || !Array.isArray(data.features) || data.exceededTransferLimit || data.properties?.exceededTransferLimit || data.features.length >= 2000) throw new Error("Incomplete ward reference");
  if (!data.features.every((f: AuditWardFeature) => f?.properties && ["Polygon", "MultiPolygon"].includes(f.geometry?.type) && Array.isArray(f.geometry.coordinates))) throw new Error("Invalid ward reference");
  return data.features;
}