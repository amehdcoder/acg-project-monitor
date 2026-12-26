import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { loadNigeriaGeo, resolveFromMap } from "./lgaGeo";
import { useLeafletStreetView } from "@/components/maps/LeafletStreetView";

export interface ChoroCell {
  fill: string;
  /** Optional fill opacity override (default 0.72). */
  opacity?: number | undefined;
  /** Pre-rendered HTML for the boundary popup. */
  popupHtml?: string | undefined;
}

interface NigeriaChoroplethProps {
  /** Keyed by lgaKey(state, lga). */
  cells: Map<string, ChoroCell>;
  height?: number | undefined;
  selectedState?: string | undefined;
  selectedLga?: string | undefined;
  /** Reference basemap labels on/off. */
  showBasemap?: boolean | undefined;
  showStreetView?: boolean | undefined;
  className?: string | undefined;
  /**
   * Fires when a boundary is clicked so the dashboard can drill down to that
   * administrative unit (zoom + filter). Receives the clicked unit's state/LGA.
   */
  onSelectUnit?: ((state: string, lga: string) => void) | undefined;
}

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

/**
 * Reusable Nigeria LGA choropleth used by the concordance map and the
 * per-disease achievement maps. Loads the cached boundary file once and recolours
 * fills whenever `cells` changes — no duplicated Leaflet plumbing per map.
 */
export default function NigeriaChoropleth({
  cells,
  height = 420,
  selectedState = "All",
  selectedLga = "All",
  showBasemap = true,
  showStreetView = true,
  className,
  onSelectUnit,
}: NigeriaChoroplethProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const { attach: attachSv, panel: streetViewPanel } = useLeafletStreetView();
  const layerRef = useRef<L.GeoJSON | null>(null);
  const [geo, setGeo] = useState<any | null>(null);
  const [tick, setTick] = useState(0);

  // Keep the latest select handler in a ref so click bindings stay live without
  // forcing the whole thematic layer to re-render on every parent re-render.
  const onSelectRef = useRef(onSelectUnit);
  onSelectRef.current = onSelectUnit;

  useEffect(() => {
    let cancelled = false;
    loadNigeriaGeo().then((d) => { if (!cancelled) setGeo(d); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Initialise the Leaflet map once the container has real dimensions.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    const init = () => {
      try {
        const map = L.map(container, { zoomControl: true, attributionControl: false, minZoom: 3, maxZoom: 12 });
        if (showBasemap) {
          L.tileLayer("https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png", {
            subdomains: "abcd", maxZoom: 19, opacity: 0.9,
          }).addTo(map);
        }
        map.setView([9.082, 8.6753], 6);
        mapRef.current = map;
        if (showStreetView) attachSv(map);
        setTimeout(() => { try { map.invalidateSize(); } catch { /* noop */ } }, 0);
        setTick((t) => t + 1);
      } catch (e) { console.warn("Choropleth init failed", e); }
    };
    if (container.clientWidth === 0 || container.clientHeight === 0) {
      const ro = new ResizeObserver(() => {
        if (container.clientWidth > 0 && container.clientHeight > 0 && !mapRef.current) {
          init();
          ro.disconnect();
        }
      });
      ro.observe(container);
      return () => ro.disconnect();
    }
    init();
  return undefined;
}, [showBasemap, showStreetView]);

  useEffect(() => () => { if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } }, []);

  // (Re)draw the thematic layer whenever the data or scope changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geo) return;

    if (layerRef.current) { try { map.removeLayer(layerRef.current); } catch { /* noop */ } layerRef.current = null; }

    const fullBounds = L.latLngBounds([]); // entire Nigeria — always available
    const scopeBounds = L.latLngBounds([]); // bounds of the selected unit(s) only
    const hasScope = selectedState !== "All" || selectedLga !== "All";

    const inScope = (feature: any) => {
      const st = feature?.properties?.state || "";
      const lg = feature?.properties?.lga || "";
      if (selectedState !== "All" && norm(st) !== norm(selectedState)) return false;
      if (selectedLga !== "All" && norm(lg) !== norm(selectedLga)) return false;
      return true;
    };

    // Render every Nigerian LGA so the full country is always on screen.
    // Out-of-scope boundaries are dimmed; in-scope boundaries carry the data fill.
    const layer = L.geoJSON(geo, {
      style: (feature: any) => {
        const scoped = inScope(feature);
        const cell = scoped ? resolveFromMap(cells, feature?.properties?.state, feature?.properties?.lga) : undefined;
        return {
          fillColor: cell?.fill ?? "#e2e8f0",
          fillOpacity: cell ? (cell.opacity ?? 0.72) : scoped ? 0.18 : 0.05,
          color: scoped ? (cell ? "#ffffff" : "#cbd5e1") : "#e2e8f0",
          weight: scoped ? (cell ? 1.2 : 0.5) : 0.3,
          opacity: scoped ? 1 : 0.5,
        } as L.PathOptions;
      },
      onEachFeature: (feature: any, lyr: L.Layer) => {
        const scoped = inScope(feature);
        const cell = scoped ? resolveFromMap(cells, feature?.properties?.state, feature?.properties?.lga) : undefined;
        if (cell?.popupHtml) (lyr as L.Path).bindPopup(cell.popupHtml, { maxWidth: 280 });
        const st = feature?.properties?.state || "";
        const lg = feature?.properties?.lga || "";
        // Every boundary is clickable for drill-down (zoom + filter to the unit).
        const clickable = !!onSelectRef.current;
        if (clickable) {
          (lyr as any).options.interactive = true;
          if ((lyr as any).getElement) {
            try { (lyr as any).on("add", () => { const el = (lyr as any).getElement?.(); if (el) el.style.cursor = "pointer"; }); } catch { /* noop */ }
          }
        }
        lyr.on({
          mouseover: () => { try { (lyr as L.Path).setStyle({ weight: 2.4, color: "#0f172a" }); (lyr as any).bringToFront?.(); } catch { /* noop */ } },
          mouseout: () => { try { layer.resetStyle(lyr as any); } catch { /* noop */ } },
          click: () => { try { onSelectRef.current?.(st, lg); } catch { /* noop */ } },
        });
        try {
          const b = (lyr as any).getBounds();
          fullBounds.extend(b);
          if (scoped) scopeBounds.extend(b);
        } catch { /* noop */ }
      },
    });
    layer.addTo(map);
    layerRef.current = layer;

    // Drill-down behaviour: when an admin unit is selected, zoom to it; otherwise
    // keep the whole of Nigeria visible.
    requestAnimationFrame(() => {
      try {
        map.invalidateSize();
        const target = hasScope && scopeBounds.isValid() ? scopeBounds : fullBounds;
        map.setMaxBounds(undefined as any);
        if (target.isValid()) {
          map.fitBounds(target, { padding: hasScope ? [24, 24] : [8, 8] });
          const fitZoom = map.getZoom();
          map.setMinZoom(Math.max(2, fitZoom - (hasScope ? 4 : 1)));
          map.setMaxBounds(fullBounds.isValid() ? fullBounds.pad(0.5) : undefined as any);
        } else {
          map.setView([9.082, 8.6753], 6);
        }
      } catch { /* noop */ }
    });
  }, [geo, cells, selectedState, selectedLga, tick]);


  // Keep the canvas sized when the panel becomes visible / window resizes.
  useEffect(() => {
    const fix = () => { try { mapRef.current?.invalidateSize(); } catch { /* noop */ } };
    const timers = [setTimeout(fix, 150), setTimeout(fix, 600), setTimeout(fix, 1500)];
    window.addEventListener("resize", fix);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("resize", fix); };
  }, [geo]);

  return (
    <>
      <div ref={containerRef} className={className} style={{ width: "100%", height }} />
      {showStreetView && streetViewPanel}
    </>
  );
}
