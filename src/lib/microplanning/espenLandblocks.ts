import L from "leaflet";
import { escapeHtmlText } from "@/lib/security/escapeHtml";
import { renderBatches } from "./renderBatches";
import { groupByState, type HeatEntry } from "./heatmaps";
import { buildLandblocks, SETTLEMENT_RADIUS_KM, type Landblock } from "./landblocks";
import type { AdminBoundary } from "./nigeriaAdminBoundaries";

export interface EspenLandblockEntry extends HeatEntry {
  settlement_name?: string | null;
  flhf_name?: string | null;
}

export interface EspenLandblock<T extends EspenLandblockEntry = EspenLandblockEntry> extends Landblock {
  entry: T;
  lat: number;
  lng: number;
  state: string;
}

export interface EspenLandblockModel<T extends EspenLandblockEntry = EspenLandblockEntry> {
  blocks: EspenLandblock<T>[];
  noGps: number;
  outside: number;
}

/**
 * Build the same nearest-settlement, five-kilometre landblocks used by the
 * ESPEN/Crosscut Planning maps. Each block retains its source record so every
 * map can colour the identical geometry with its own measured theme.
 */
export function buildEspenLandblockModel<T extends EspenLandblockEntry>(
  entries: readonly T[],
  stateFeatures: readonly AdminBoundary[],
  lgaFeatures: readonly AdminBoundary[] = [],
): EspenLandblockModel<T> {
  const lgaShapes = new Map<string, AdminBoundary["geometry"][]>();
  lgaFeatures.forEach((feature) => {
    const key = feature.properties.state.trim().toUpperCase().replace(/\s+STATE$/, "");
    const list = lgaShapes.get(key) ?? [];
    list.push(feature.geometry);
    lgaShapes.set(key, list);
  });
  const groups = groupByState([...entries], [...stateFeatures]);
  const shapes = new Map<string, AdminBoundary["geometry"][]>();
  stateFeatures.forEach((feature) => {
    const key = feature.properties.state.trim().toUpperCase().replace(/\s+STATE$/, "");
    const list = shapes.get(key) ?? [];
    list.push(feature.geometry);
    shapes.set(key, list);
  });

  const blocks: EspenLandblock<T>[] = [];
  let noGps = 0;
  let outside = 0;
  for (const group of groups) {
    noGps += group.noGps;
    outside += group.outside;
    const key = group.state.trim().toUpperCase().replace(/\s+STATE$/, "");
    const cells = buildLandblocks(
      group.points.map((point) => ({
        lat: point.lat,
        lng: point.lng,
        pop: Number(point.entry.estimated_total_population) || 0,
      })),
      shapes.get(key) ?? [],
      undefined,
      lgaShapes.get(key) ?? [],
    );
    cells.forEach((cell) => {
      const point = group.points[cell.index];
      if (!point) return;
      blocks.push({ ...cell, entry: point.entry as T, lat: point.lat, lng: point.lng, state: group.state });
    });
  }
  return { blocks, noGps, outside };
}

export interface EspenLandblockStyle {
  fillColor: string;
  label: string;
}

interface DrawOptions<T extends EspenLandblockEntry> {
  getStyle: (block: EspenLandblock<T>) => EspenLandblockStyle;
  popup?: (block: EspenLandblock<T>, style: EspenLandblockStyle) => string;
  onBlockClick?: (block: EspenLandblock<T>) => void;
  fillOpacity?: number;
}

const esc = (value: unknown) => escapeHtmlText(String(value ?? ""));

/** Draw lightweight, batched ESPEN landblocks below routes and above the base map. */
export function drawEspenLandblocks<T extends EspenLandblockEntry>(
  map: L.Map,
  blocks: readonly EspenLandblock<T>[],
  options: DrawOptions<T>,
) {
  const paneName = "espen-landblocks";
  const pane = map.getPane(paneName) ?? map.createPane(paneName);
  pane.style.zIndex = "395";
  const renderer = L.canvas({ pane: paneName, tolerance: 4 });
  const group = L.layerGroup().addTo(map);
  const attribution = `Landblocks: nearest mapped settlement, maximum ${SETTLEMENT_RADIUS_KM} km`;
  map.attributionControl?.addAttribution(attribution);

  const cancel = renderBatches([...blocks], (block) => {
    const style = options.getStyle(block);
    const layer = L.geoJSON(
      { type: "MultiPolygon", coordinates: block.rings } as never,
      {
        pane: paneName,
        style: {
          renderer,
          className: "espen-landblock",
          color: "#5F6B73",
          weight: 0.45,
          opacity: 0.7,
          fill: true,
          fillColor: style.fillColor,
          fillOpacity: options.fillOpacity ?? 0.9,
        },
      },
    );
    const e = block.entry;
    const name = e.settlement_name || e.community_name || "Mapped place";
    const popup = options.popup?.(block, style) ?? `<div style="font:12px system-ui;min-width:210px">
      <div style="font-weight:750;font-size:14px;margin-bottom:2px">${esc(name)}</div>
      <div style="color:#52606D">${esc(e.ward || "Ward not recorded")} · ${esc(e.lga || "LGA not recorded")} · ${esc(e.state || block.state)}</div>
      <div style="margin:7px 0;padding:5px 7px;border-left:4px solid ${escapeHtmlText(style.fillColor)};background:#F2F4F5">${esc(style.label)}</div>
      <table style="width:100%;font-size:11px;line-height:1.75">
        <tr><td>Population</td><td style="text-align:right;font-weight:700">${Number(e.estimated_total_population) > 0 ? esc(Number(e.estimated_total_population).toLocaleString()) : "Not recorded"}</td></tr>
        <tr><td>Landblock area</td><td style="text-align:right">${esc(block.areaKm2.toFixed(1))} km²</td></tr>
        <tr><td>Population density</td><td style="text-align:right">${esc(Math.round(block.density).toLocaleString())} / km²</td></tr>
        <tr><td>GPS</td><td style="text-align:right">${esc(block.lat.toFixed(5))}, ${esc(block.lng.toFixed(5))}</td></tr>
      </table>
      <div style="margin-top:6px;color:#52606D;font-size:10px">Nearest-settlement area, limited to ${SETTLEMENT_RADIUS_KM} km and clipped to its LGA.</div>
    </div>`;
    layer.bindPopup(popup, { maxWidth: 320 });
    if (options.onBlockClick) layer.on("click", () => options.onBlockClick?.(block));
    layer.addTo(group);
  });

  return () => {
    cancel();
    group.clearLayers();
    map.removeLayer(group);
    map.attributionControl?.removeAttribution(attribution);
  };
}
