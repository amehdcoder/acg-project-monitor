import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet/leaflet-maplibre-gl.js";
import "maplibre-gl/dist/maplibre-gl.css";

// MapLibre v5 includes its classic worker; do not feed it Vite's module workers.
// If upgrading to v6, configure its .mjs worker before creating a layer.

/** Keyless light cartography, with a raster fallback for non-WebGL devices. */
export function addChecklistBasemap(map: L.Map): () => void {
  let vector: L.MaplibreGL | undefined;
  let disposed = false;
  let loaded = false;
  const raster = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  const fallback = () => {
    if (disposed || loaded) return;
    if (vector && map.hasLayer(vector)) map.removeLayer(vector);
  };
  const timer = window.setTimeout(fallback, 15000);
  try {
    vector = maplibreGL({
      style: "https://tiles.openfreemap.org/styles/positron",
    }).addTo(map);
    vector.getMaplibreMap().once("load", () => {
      if (disposed || !vector || !map.hasLayer(vector)) return;
      loaded = true;
      window.clearTimeout(timer);
      map.removeLayer(raster);
    });
  } catch {
    fallback();
  }
  return () => {
    disposed = true;
    window.clearTimeout(timer);
  };
}