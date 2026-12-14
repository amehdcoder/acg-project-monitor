export const AUDIT_IMAGERY_SERVICE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer";
export const AUDIT_IMAGERY_REFERENCE = "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9";
export interface ImageryCitation { source: string; date: string; resolutionM: number | null; accuracyM: number | null; minZoom: number | null; maxZoom: number | null; release: string }
const number = (v: unknown) => v == null || String(v).trim() === "" || String(v).toLowerCase() === "null" || !Number.isFinite(Number(v)) ? null : Number(v);
export function parseImageryCitations(data: any, zoom: number): ImageryCitation[] {
  if (data?.error || !Array.isArray(data?.results)) throw new Error("Imagery metadata unavailable");
  return data.results.filter((r: any) => r.layerId === 4).map((r: any) => {
    const a = r.attributes || {};
    const rawDate = String(a["DATE (YYYYMMDD)"] || "");
    return { source: [a.SOURCE, a.SOURCE_INFO, a.DESCRIPTION].filter((v: any) => v && v !== "Null").join(" · "), date: /^\d{8}$/.test(rawDate) ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6)}` : "", resolutionM: number(a["RESOLUTION (M)"]), accuracyM: number(a["ACCURACY (M)"]), minZoom: number(a.FROM_CACHE_LEVEL), maxZoom: number(a.TO_CACHE_LEVEL), release: a.ReleaseName === "Null" ? "" : a.ReleaseName || "" };
  }).filter((c: ImageryCitation) => (c.minZoom == null || zoom >= c.minZoom) && (c.maxZoom == null || zoom <= c.maxZoom));
}
export async function fetchImageryCitations(lat: number, lng: number, zoom: number, signal: AbortSignal): Promise<ImageryCitation[]> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) controller.abort();
  const timer = setTimeout(cancel, 10000);
  try {
  const params = new URLSearchParams({ f: "json", geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", sr: "4326", layers: "all:4", mapExtent: `${lng - .01},${lat - .01},${lng + .01},${lat + .01}`, imageDisplay: "800,600,96", tolerance: "1", returnGeometry: "false" });
  const response = await fetch(`${AUDIT_IMAGERY_SERVICE}/identify?${params}`, { signal: controller.signal });
  if (!response.ok) throw new Error("Imagery metadata unavailable");
  return parseImageryCitations(await response.json(), zoom);
  } finally { clearTimeout(timer); signal.removeEventListener("abort", cancel); }
}