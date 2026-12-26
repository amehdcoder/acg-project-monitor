import L from "leaflet";
import { escapeHtmlText } from "@/lib/security/escapeHtml";
import { adminBoundaryPalette, adminStateKey, loadNigeriaAdminBoundaries, NIGERIA_ADMIN_ATTRIBUTION, type AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";

export const WARD_QUERY_URL = "https://services3.arcgis.com/BU6Aadhn6tbBEdyk/arcgis/rest/services/GRID3_NGA_operational_wards_v4_0/FeatureServer/0/query";
const WARD_ATTRIBUTION = '<a href="https://grid3.org/" target="_blank" rel="noopener noreferrer">Wards: GRID3 operational wards v4.0</a>';
type Ward = { type: "Feature"; properties: { ward: string; lga: string; state: string }; geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon };
type Wards = { type: "FeatureCollection"; features: Ward[] };
type Box = { west: number; south: number; east: number; north: number };
export const checklistLabelLevel = (zoom: number) => zoom < 8 ? "state" : zoom < 11 ? "lga" : "ward";
const wardCache = new Map<string, Promise<Wards>>();

/** Only the public viewport is sent to GRID3, never field records or collector details. */
export function loadChecklistWards(box: Box): Promise<Wards> {
  const envelope = {
    xmin: Math.floor(box.west * 50) / 50, ymin: Math.floor(box.south * 50) / 50,
    xmax: Math.ceil(box.east * 50) / 50, ymax: Math.ceil(box.north * 50) / 50,
    spatialReference: { wkid: 4326 },
  };
  const key = JSON.stringify(envelope);
  if (!wardCache.has(key)) {
    const request = (async () => {
      const features: Ward[] = [];
      for (let page = 0; page < 10; page++) {
        const q = new URLSearchParams({ where: "1=1", geometry: key, geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects", outFields: "ward,lga,state", returnGeometry: "true", geometryPrecision: "5", maxAllowableOffset: "0.0002", outSR: "4326", orderByFields: "OBJECTID", resultOffset: String(page * 1000), resultRecordCount: "1000", f: "geojson" });
        const response = await fetch(`${WARD_QUERY_URL}?${q}`, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error("Ward boundaries unavailable; reconnect to load GRID3 wards.");
        const data = await response.json();
        if (data.error || data.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error("GRID3 ward boundaries could not be verified.");
        features.push(...data.features);
        if (!data.exceededTransferLimit && !data.properties?.exceededTransferLimit && data.features.length < 1000) return { type: "FeatureCollection", features } as Wards;
      }
      throw new Error("Zoom in further to load complete ward boundaries.");
    })();
    wardCache.set(key, request);
    if (wardCache.size > 24) wardCache.delete(wardCache.keys().next().value!);
    request.catch(() => { if (wardCache.get(key) === request) wardCache.delete(key); });
  }
  return wardCache.get(key)!;
}

export function attachChecklistBoundaries(map: L.Map, scope: { states?: string[] | undefined; lga?: string | undefined; ward?: string | undefined }, onStatus: (status: string) => void = () => {}) {
  const groups = L.layerGroup().addTo(map), wards = L.layerGroup().addTo(map), labels = L.layerGroup().addTo(map);
  const canvas = L.canvas({ padding: 0.2, pane: "checklist-admin" });
  const wardCanvas = L.canvas({ padding: 0.2, pane: "checklist-wards" });
  const palette = adminBoundaryPalette();
  for (const [name, z] of [["checklist-admin", "450"], ["checklist-wards", "455"], ["checklist-labels", "475"]] as const) {
    const pane = map.getPane(name) ?? map.createPane(name); pane.style.zIndex = z; pane.style.pointerEvents = "none";
  }
  let live = true, revision = 0, timer: ReturnType<typeof setTimeout>;
  let stateFeatures: AdminBoundary[] = [], lgaFeatures: AdminBoundary[] = [], wardFeatures: Ward[] = [];
  let wardKey = "";
  const states = new Set((scope.states ?? []).map(adminStateKey));
  const normal = (s: string) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const inState = (state: string) => !states.size || states.has(adminStateKey(state));
  const draw = (features: unknown[], target: L.LayerGroup, pane: string, color: string, weight: number, dashArray?: string) => {
    const style: L.PolylineOptions = { renderer: pane === "checklist-wards" ? wardCanvas : canvas, color, weight, fill: false, opacity: 0.95, dashArray, smoothFactor: 0.7 };
    L.geoJSON({ type: "FeatureCollection", features } as GeoJSON.GeoJsonObject, { pane, interactive: false, style }).addTo(target);
  };
  const updateLabels = () => {
    labels.clearLayers();
    const level = checklistLabelLevel(map.getZoom());
    const features = level === "state" ? stateFeatures : level === "lga" ? lgaFeatures : wardFeatures;
    const occupied: { x: number; y: number; w: number }[] = [];
    for (const f of features) {
      const name = level === "state" ? f.properties.state : level === "lga" ? f.properties.lga : (f as Ward).properties.ward;
      if (!name) continue;
      const props = f.properties as AdminBoundary["properties"];
      const center = Number.isFinite(props.center_lat) && Number.isFinite(props.center_lon)
        ? L.latLng(props.center_lat, props.center_lon) : L.geoJSON(f as GeoJSON.GeoJsonObject).getBounds().getCenter();
      if (!map.getBounds().contains(center)) continue;
      const p = map.latLngToContainerPoint(center), w = Math.min(220, name.length * 7 + 20);
      if (occupied.some((b) => Math.abs(b.y - p.y) < 23 && Math.abs(b.x - p.x) < (b.w + w) / 2 + 8)) continue;
      occupied.push({ x: p.x, y: p.y, w });
      L.marker(center, { pane: "checklist-labels", interactive: false, keyboard: false, icon: L.divIcon({ className: "checklist-admin-label-anchor", iconSize: [0, 0], html: `<span class="checklist-admin-label checklist-admin-label-${level}">${escapeHtmlText(name)}</span>` }) }).addTo(labels);
      if (occupied.length >= 120) break;
    }
  };
  const update = async () => {
    if (!live) return;
    const current = ++revision;
    updateLabels();
    if (map.getZoom() < 10) { wards.clearLayers(); wardFeatures = []; wardKey = ""; onStatus("State names at wider zoom · LGA names at zoom 8–10 · Ward names from zoom 11"); return; }
    const bounds = map.getBounds();
    const box = { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() };
    const key = JSON.stringify(box);
    if (wardKey === key && wardFeatures.length) { onStatus(`${wardFeatures.length} ward boundaries · GRID3 operational reference`); return; }
    onStatus("Loading GRID3 ward boundaries…");
    try {
      const data = await loadChecklistWards(box);
      if (!live || current !== revision) return;
      wardFeatures = data.features.filter((f) => inState(f.properties.state))
        .sort((a, b) => Number(normal(b.properties.ward) === normal(scope.ward ?? "")) - Number(normal(a.properties.ward) === normal(scope.ward ?? "")));
      wardKey = key;
      wards.clearLayers();
      draw(wardFeatures, wards, "checklist-wards", palette.lga, 1.2, "4 3");
      updateLabels();
      onStatus(wardFeatures.length ? `${wardFeatures.length} ward boundaries · GRID3 operational reference` : "No GRID3 ward boundaries available in this view.");
    } catch (e) {
      if (live && current === revision) { wards.clearLayers(); wardFeatures = []; updateLabels(); onStatus(e instanceof Error ? e.message : "Ward boundaries unavailable."); }
    }
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => void update(), 120); };
  map.on("moveend zoomend", schedule);
  map.attributionControl?.addAttribution(NIGERIA_ADMIN_ATTRIBUTION);
  map.attributionControl?.addAttribution(WARD_ATTRIBUTION);
  onStatus("Loading State and LGA boundaries…");
  loadNigeriaAdminBoundaries().then((data) => {
    if (!live) return;
    stateFeatures = data.states.features.filter((f) => inState(f.properties.state));
    // Administrative context is public; record filters must not erase neighbouring outlines.
    lgaFeatures = data.lgas.features.filter((f) => inState(f.properties.state))
      .sort((a, b) => Number(normal(b.properties.lga ?? "") === normal(scope.lga ?? "")) - Number(normal(a.properties.lga ?? "") === normal(scope.lga ?? "")));
    draw(lgaFeatures, groups, "checklist-admin", palette.casing, 3.5);
    draw(lgaFeatures, groups, "checklist-admin", palette.lga, 1.5);
    draw(stateFeatures, groups, "checklist-admin", palette.casing, 6);
    draw(stateFeatures, groups, "checklist-admin", palette.state, 3);
    void update();
  }).catch(() => live && onStatus("State/LGA boundaries unavailable; reconnect to reload."));
  return () => {
    live = false; revision++; clearTimeout(timer); map.off("moveend zoomend", schedule);
    groups.remove(); wards.remove(); labels.remove(); canvas.remove(); wardCanvas.remove();
    map.attributionControl?.removeAttribution(NIGERIA_ADMIN_ATTRIBUTION); map.attributionControl?.removeAttribution(WARD_ATTRIBUTION);
  };
}