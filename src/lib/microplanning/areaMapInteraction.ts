import L from 'leaflet';
export const AREA_INSPECT_EVENT = 'microplan-area-inspect';
export function inspectMapArea(lat: number, lng: number) {
  window.dispatchEvent(new CustomEvent(AREA_INSPECT_EVENT,{detail:{lat,lng}}));
}
const landblockHits = new WeakMap<L.Map, Set<(latlng: L.LatLng) => boolean>>();
/** Register a geometric hit-test so clicks on drawn areas open their tooltip, not area inspection. */
export function registerAreaHit(map: L.Map, hit: (latlng: L.LatLng) => boolean) {
  const set = landblockHits.get(map) ?? new Set(); set.add(hit); landblockHits.set(map, set);
  return () => { set.delete(hit); };
}
export function isBlankAreaClick(event: L.LeafletMouseEvent, container: HTMLElement, map?: L.Map) {
  const source = (event as L.LeafletMouseEvent & { sourceTarget?: unknown }).sourceTarget;
  if (map && source && source !== map) return false;
  if (map && [...(landblockHits.get(map) ?? [])].some((hit) => hit(event.latlng))) return false;
  // Cluster/pin events may propagate after their DOM node was replaced.
  // A known layer source is never a blank-area click, even without a target.
  if ((event as L.LeafletMouseEvent & { layer?: L.Layer | undefined }).layer) return false;
  const target = event.originalEvent?.target;
  if (!(target instanceof Element)) return false;
  return target === container || !target.closest('.leaflet-interactive,.leaflet-marker-icon,.leaflet-popup,.leaflet-control');
}
export function attachAreaInspection(map: L.Map) {
  const inspect = (e: L.LeafletMouseEvent) => { if (isBlankAreaClick(e,map.getContainer(),map)) inspectMapArea(e.latlng.lat,e.latlng.lng); };
  map.on('click',inspect);
  const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:21,attribution:'© OpenStreetMap contributors'});
  const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:21,attribution:'© Esri, Vantor, Earthstar Geographics, GIS User Community'});
  const hybrid=L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:21,attribution:'© Esri, Vantor, Earthstar Geographics, GIS User Community'}),L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:18,maxZoom:21,attribution:'© Esri reference labels'})]);
  // Register the existing street layer so selecting imagery actually removes it.
  let base: L.Layer = streets;
  map.eachLayer(layer=>{if(layer instanceof L.TileLayer) base=layer;});
  L.control.layers({'Street map':base,'Satellite imagery':satellite,'Hybrid satellite + labels':hybrid},undefined,{position:'topright'}).addTo(map);
  return () => { map.off('click',inspect); };
}