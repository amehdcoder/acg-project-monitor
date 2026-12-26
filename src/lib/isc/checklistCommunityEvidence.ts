/** Manually requested public map evidence; never an automatic bulk geocoder. */
export const OSM_AUDIT_ENDPOINT = "https://overpass-api.de/api/interpreter";
export const COMMUNITY_EVIDENCE_LIMITATION = "OpenStreetMap is community-maintained and may be incomplete or outdated. Mapped-area containment concerns the coordinate only, not the device uncertainty radius or proof of attendance. Nearby place labels are not community boundaries. Confirm with local field evidence; neither map names nor imagery establish dishonesty.";
export interface CommunityCandidate {
  name: string;
  kind: string;
  basis: "mapped-area" | "nearby-label";
  sourceUrl: string;
  distanceM: number | null;
  editedAt: string;
}
export interface CommunityEvidence {
  status: "mapped-area" | "nearby-only" | "ambiguous" | "no-reference";
  candidates: CommunityCandidate[];
  suggestedCommunity: string | null;
  grid3Agreement: "name-agrees" | "names-differ" | "not-comparable";
  retrievedAt: string;
  osmDataAt: string;
  osmAreaDataAt: string;
  query: string;
  endpoint: string;
}
const key = (name: string) => name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const placeKinds = new Set(["city", "town", "village", "hamlet", "suburb", "neighbourhood", "quarter", "isolated_dwelling"]);
function metres(lat: number, lng: number, toLat: number, toLng: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin((toLat - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(toLat * rad) * Math.sin((toLng - lng) * rad / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
export function communityQuery(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error("Invalid GPS coordinate");
  // Area lookup establishes mapped containment, not a nearest reverse-geocode guess.
  return `[out:json][timeout:12];is_in(${lat.toFixed(6)},${lng.toFixed(6)})->.a;area.a[place~"^(city|town|village|hamlet|suburb|neighbourhood|quarter|isolated_dwelling)$"][name];out tags;node(around:3000,${lat.toFixed(6)},${lng.toFixed(6)})[place~"^(city|town|village|hamlet|suburb|neighbourhood|quarter|isolated_dwelling)$"][name];out meta 100;`;
}
export function resolveCommunityEvidence(data: any, lat: number, lng: number, grid3Name: string | null, query = communityQuery(lat, lng)): CommunityEvidence {
  if (data?.error) throw new Error("The public map service rejected this check. No community conclusion was made; use the direct map link for manual review.");
  if (!Array.isArray(data?.elements) || data.remark || data.elements.length >= 100) throw new Error("The public map response is incomplete; no community conclusion was made.");
  const all: CommunityCandidate[] = [];
  for (const e of data.elements) {
    if (!Number.isSafeInteger(e.id) || !placeKinds.has(e.tags?.place) || typeof e.tags?.name !== "string" || !e.tags.name.trim()) continue;
    const area = e.type === "area";
    if (!area && (e.type !== "node" || !Number.isFinite(e.lat) || !Number.isFinite(e.lon))) continue;
    if (area && e.id < 2400000000) continue;
    const type = area ? e.id >= 3600000000 ? "relation" : "way" : "node";
    const id = area ? e.id - (type === "relation" ? 3600000000 : 2400000000) : e.id;
    const distanceM = area ? null : metres(lat, lng, e.lat, e.lon);
    if (distanceM !== null && distanceM > 3000) continue;
    all.push({ name: e.tags.name.trim(), kind: e.tags.place, basis: area ? "mapped-area" : "nearby-label", sourceUrl: `https://www.openstreetmap.org/${type}/${id}`, distanceM, editedAt: typeof e.timestamp === "string" ? e.timestamp : "" });
  }
  const areas = all.filter(c => c.basis === "mapped-area");
  const labels = all.filter(c => c.basis === "nearby-label").sort((a, b) => a.distanceM! - b.distanceM!);
  const names = new Set(areas.map(c => key(c.name)));
  const status = names.size > 1 ? "ambiguous" : areas.length ? "mapped-area" : labels.length ? "nearby-only" : "no-reference";
  // Conflicting/overlapping names are withheld; nearby labels are never promoted.
  const suggestedCommunity = status === "mapped-area" ? areas[0]!.name : null;
  return { status, suggestedCommunity, candidates: [...areas, ...labels.slice(0, 5)].slice(0, 12), grid3Agreement: suggestedCommunity && grid3Name ? key(suggestedCommunity) === key(grid3Name) ? "name-agrees" : "names-differ" : "not-comparable", retrievedAt: new Date().toISOString(), osmDataAt: data.osm3s?.timestamp_osm_base || "", osmAreaDataAt: data.osm3s?.timestamp_areas_base || "", query, endpoint: OSM_AUDIT_ENDPOINT };
}
let busy = false;
let lastRequest = 0;
export async function fetchCommunityEvidence(lat: number, lng: number, grid3Name: string | null, signal: AbortSignal): Promise<CommunityEvidence> {
  const query = communityQuery(lat, lng);
  if (busy || Date.now() - lastRequest < 5000) throw new Error("A public map check is already running or cooling down. Please try again shortly.");
  busy = true; lastRequest = Date.now();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) controller.abort();
  const timer = setTimeout(cancel, 16000);
  try {
    const response = await fetch(OSM_AUDIT_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ data: query }), signal: controller.signal, referrerPolicy: "no-referrer" });
    if (!response.ok) throw new Error(`Public map service unavailable (${response.status}). Existing audit evidence is unchanged; retry later.`);
    return resolveCommunityEvidence(await response.json(), lat, lng, grid3Name, query);
  } finally {
    clearTimeout(timer); signal.removeEventListener("abort", cancel); busy = false;
  }
}