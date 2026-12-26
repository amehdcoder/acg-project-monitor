import L from "leaflet";
import { escapeHtmlText } from "@/lib/security/escapeHtml";
import { registerAreaHit } from "./areaMapInteraction";
import { geometryContains, groupByState, HEAT_GRADIENT, normState, type HeatEntry } from "./heatmaps";
import type { AdminBoundary } from "./nigeriaAdminBoundaries";

export const HEAT_SUPPORT_RADIUS_KM = 5;
export const HEAT_SUPPORT_AREA_KM2 = Math.PI * HEAT_SUPPORT_RADIUS_KM ** 2;

export interface ContinuousHeatEntry extends HeatEntry {
  settlement_name?: string | null | undefined;
  flhf_name?: string | null | undefined;
}

export interface ContinuousHeatPoint<T extends ContinuousHeatEntry = ContinuousHeatEntry> {
  entry: T;
  lat: number;
  lng: number;
  state: string;
  lgaName: string;
  boundary: AdminBoundary;
  /** A common 5 km neighbourhood support, not an invented settlement polygon. */
  areaKm2: number;
  density: number;
}

export interface ContinuousHeatModel<T extends ContinuousHeatEntry = ContinuousHeatEntry> {
  points: ContinuousHeatPoint<T>[];
  noGps: number;
  outside: number;
  unassigned: number;
}

type Ring = number[][];
type Geom = AdminBoundary["geometry"];

/** Index of the nearest boundary outline, limited to approximately 10 km. */
export function nearestBoundary(shapes: readonly Geom[], lat: number, lng: number): number {
  let best = -1;
  let bestDistance = 0.09 * 0.09;
  const kx = Math.cos((lat * Math.PI) / 180);
  shapes.forEach((shape, index) => {
    const visit = (value: unknown) => {
      if (!Array.isArray(value) || !value.length) return;
      if (Array.isArray(value[0]) && typeof (value[0] as unknown[])[0] === "number") {
        const ring = value as Ring;
        for (let i = 1; i < ring.length; i++) {
          const ax = (ring[i - 1]![0]! - lng) * kx;
          const ay = ring[i - 1]![1]! - lat;
          const bx = (ring[i]![0]! - lng) * kx;
          const by = ring[i]![1]! - lat;
          const dx = bx - ax;
          const dy = by - ay;
          const length = dx * dx + dy * dy;
          const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
          const px = ax + t * dx;
          const py = ay + t * dy;
          const distance = px * px + py * py;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = index;
          }
        }
      } else value.forEach(visit);
    };
    visit(shape.coordinates);
  });
  return best;
}

/**
 * Build weighted heat points from the same scoped, corrected GPS used by the
 * other dashboard views. Every point owns one real COD LGA boundary. Records
 * that cannot be assigned safely are omitted rather than smoothed across LGAs.
 */
export function buildContinuousHeatModel<T extends ContinuousHeatEntry>(
  entries: readonly T[],
  stateFeatures: readonly AdminBoundary[],
  lgaFeatures: readonly AdminBoundary[],
): ContinuousHeatModel<T> {
  const groups = groupByState([...entries], [...stateFeatures]);
  const lgasByState = new Map<string, AdminBoundary[]>();
  lgaFeatures.forEach((feature) => {
    const key = normState(feature.properties.state);
    const list = lgasByState.get(key) ?? [];
    list.push(feature);
    lgasByState.set(key, list);
  });

  const points: ContinuousHeatPoint<T>[] = [];
  let noGps = 0;
  let outside = 0;
  let unassigned = 0;
  for (const group of groups) {
    noGps += group.noGps;
    outside += group.outside;
    const key = normState(group.state);
    // Name differences between boundary sources must not leave valid GPS
    // unassigned; containment, not the recorded LGA label, decides the match.
    const candidates = lgasByState.get(key)?.length ? lgasByState.get(key)! : [...lgaFeatures];
    for (const point of group.points) {
      let index = candidates.findIndex((feature) => geometryContains(feature.geometry, point.lat, point.lng));
      if (index < 0) index = nearestBoundary(candidates.map((feature) => feature.geometry), point.lat, point.lng);
      if (index < 0) {
        unassigned++;
        continue;
      }
      const boundary = candidates[index];
      const population = Number(point.entry.estimated_total_population) || 0;
      points.push({
        entry: point.entry as T,
        lat: point.lat,
        lng: point.lng,
        state: group.state,
        lgaName: boundary!.properties.lga || String(point.entry.lga || "LGA not recorded"),
        boundary: boundary!,
        areaKm2: HEAT_SUPPORT_AREA_KM2,
        density: population / HEAT_SUPPORT_AREA_KM2,
      });
    }
  }
  return { points, noGps, outside, unassigned };
}

export interface ContinuousHeatStyle {
  /** 0–1 thematic severity/magnitude. Null means not recorded. */
  intensity: number | null;
  label: string;
}

interface DrawOptions<T extends ContinuousHeatEntry> {
  getStyle: (point: ContinuousHeatPoint<T>) => ContinuousHeatStyle;
  popup?: ((point: ContinuousHeatPoint<T>, style: ContinuousHeatStyle) => string) | undefined;
  onPointClick?: ((point: ContinuousHeatPoint<T>) => void) | undefined;
  radius?: number | undefined;
}

const esc = (value: unknown) => escapeHtmlText(String(value ?? ""));
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

type Rgb = [number, number, number];
const heatRamp = Object.entries(HEAT_GRADIENT)
  .map(([stop, color]) => ({
    stop: Number(stop),
    rgb: [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)) as Rgb,
  }))
  .sort((a, b) => a.stop - b.stop);

export function heatColor(intensity: number): Rgb {
  const value = clamp(intensity);
  const upper = heatRamp.findIndex((stop) => stop.stop >= value);
  if (upper <= 0) return heatRamp[0]?.rgb ?? [10, 34, 201];
  const a = heatRamp[upper - 1];
  const b = heatRamp[upper];
  const t = (value - a!.stop) / Math.max(0.0001, b!.stop - a!.stop);
  return a!.rgb.map((channel, index) => Math.round(channel + (b!.rgb[index]! - channel) * t)) as Rgb;
}

function createKernel(radius: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = radius * 2;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const gradient = context.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(0.2, "rgba(0,0,0,0.9)");
  gradient.addColorStop(0.45, "rgba(0,0,0,0.55)");
  gradient.addColorStop(0.7, "rgba(0,0,0,0.2)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function traceBoundary(
  context: CanvasRenderingContext2D,
  geometry: Geom,
  project: (lng: number, lat: number) => L.Point,
) {
  const polygons = geometry.type === "Polygon"
    ? [geometry.coordinates as Ring[]]
    : geometry.type === "MultiPolygon"
      ? geometry.coordinates as Ring[][]
      : [];
  context.beginPath();
  for (const rings of polygons) {
    for (const ring of rings) {
      ring.forEach(([lng, lat], index) => {
        const point = project(lng!, lat!);
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.closePath();
    }
  }
}

function boundaryPixelBounds(
  map: L.Map,
  geometry: Geom,
  radius: number,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const visit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === "number" && typeof value[1] === "number") {
      const point = map.latLngToContainerPoint([value[1], value[0]]);
      bounds.minX = Math.min(bounds.minX, point.x - radius);
      bounds.minY = Math.min(bounds.minY, point.y - radius);
      bounds.maxX = Math.max(bounds.maxX, point.x + radius);
      bounds.maxY = Math.max(bounds.maxY, point.y + radius);
    } else value.forEach(visit);
  };
  visit(geometry.coordinates);
  return bounds;
}

/**
 * Draw a genuine continuous heat surface. Each LGA is rendered through its own
 * alpha mask before compositing, so even a wide Gaussian kernel cannot bleed
 * into a neighbouring LGA. No Voronoi/choropleth polygons are created.
 */
export function drawContinuousHeatmap<T extends ContinuousHeatEntry>(
  map: L.Map,
  points: readonly ContinuousHeatPoint<T>[],
  options: DrawOptions<T>,
) {
  const paneName = "continuous-heat";
  const pane = map.getPane(paneName) ?? map.createPane(paneName);
  pane.style.zIndex = "395";
  pane.style.pointerEvents = "none";
  const canvas = L.DomUtil.create("canvas", "leaflet-heatmap-layer leaflet-layer leaflet-zoom-hide", pane);
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  const scratch = document.createElement("canvas");
  const scratchContext = scratch.getContext("2d");
  const radius = Math.round(clamp(options.radius ?? 38, 18, 56));
  const kernel = createKernel(radius);
  const styles = new Map(points.map((point) => [point, options.getStyle(point)] as const));
  const attribution = "Heat: smoothed settlement intensity, clipped to COD LGA boundaries";
  map.attributionControl?.addAttribution(attribution);
  let frame = 0;
  let removed = false;

  const draw = () => {
    frame = 0;
    if (removed || !context || !scratchContext) return;
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    context.clearRect(0, 0, size.x, size.y);
    const groups = new Map<AdminBoundary, ContinuousHeatPoint<T>[]>();
    for (const point of points) {
      if (styles.get(point)?.intensity == null) continue;
      const group = groups.get(point.boundary) ?? [];
      group.push(point);
      groups.set(point.boundary, group);
    }

    groups.forEach((group, boundary) => {
      const bounds = boundaryPixelBounds(map, boundary.geometry, radius);
      const x0 = Math.max(0, Math.floor(bounds.minX));
      const y0 = Math.max(0, Math.floor(bounds.minY));
      const x1 = Math.min(size.x, Math.ceil(bounds.maxX));
      const y1 = Math.min(size.y, Math.ceil(bounds.maxY));
      const width = x1 - x0;
      const height = y1 - y0;
      if (width <= 0 || height <= 0 || !Number.isFinite(width + height)) return;
      scratch.width = width;
      scratch.height = height;
      scratchContext.clearRect(0, 0, width, height);
      scratchContext.globalCompositeOperation = "source-over";

      for (const point of group) {
        const intensity = styles.get(point)?.intensity;
        if (intensity == null || !Number.isFinite(intensity)) continue;
        const pixel = map.latLngToContainerPoint([point.lat, point.lng]);
        scratchContext.globalAlpha = Math.max(0.08, clamp(intensity));
        scratchContext.drawImage(kernel, pixel.x - x0 - radius, pixel.y - y0 - radius);
      }
      scratchContext.globalAlpha = 1;
      const image = scratchContext.getImageData(0, 0, width, height);
      for (let index = 3; index < image.data.length; index += 4) {
        const alpha = image.data[index];
        if (alpha! < 3) {
          image.data[index] = 0;
          continue;
        }
        const [red, green, blue] = heatColor(Math.pow(alpha! / 255, 0.85));
        image.data[index - 3] = red;
        image.data[index - 2] = green;
        image.data[index - 1] = blue;
        image.data[index] = Math.round(alpha! * 0.88);
      }
      scratchContext.putImageData(image, 0, 0);
      scratchContext.globalCompositeOperation = "destination-in";
      traceBoundary(scratchContext, boundary.geometry, (lng, lat) => {
        const point = map.latLngToContainerPoint([lat, lng]);
        return L.point(point.x - x0, point.y - y0);
      });
      scratchContext.fill("evenodd");
      scratchContext.globalCompositeOperation = "source-over";
      context.drawImage(scratch, x0, y0);
    });

    // Unmeasured records remain visible as neutral evidence, never as zero heat.
    context.fillStyle = "#C3C9CF";
    context.globalAlpha = 0.85;
    for (const point of points) {
      if (styles.get(point)?.intensity != null) continue;
      const pixel = map.latLngToContainerPoint([point.lat, point.lng]);
      if (pixel.x < -3 || pixel.y < -3 || pixel.x > size.x + 3 || pixel.y > size.y + 3) continue;
      context.beginPath();
      context.arc(pixel.x, pixel.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  };

  const schedule = () => {
    if (!frame && !removed) frame = L.Util.requestAnimFrame(draw, undefined);
  };
  const reset = () => {
    if (removed) return;
    const topLeft = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(canvas, topLeft);
    const size = map.getSize();
    if (canvas.width !== size.x) canvas.width = size.x;
    if (canvas.height !== size.y) canvas.height = size.y;
    schedule();
  };

  const findHit = (latlng: L.LatLng) => {
    const click = map.latLngToContainerPoint(latlng);
    let nearest: ContinuousHeatPoint<T> | undefined;
    let distance = radius;
    for (const point of points) {
      if (!geometryContains(point.boundary.geometry, latlng.lat, latlng.lng)) continue;
      const pixel = map.latLngToContainerPoint([point.lat, point.lng]);
      const current = click.distanceTo(pixel);
      if (current <= distance) {
        nearest = point;
        distance = current;
      }
    }
    return nearest;
  };
  const unregister = registerAreaHit(map, (latlng) => !!findHit(latlng));
  const onClick = (event: L.LeafletMouseEvent) => {
    const source = (event as L.LeafletMouseEvent & { sourceTarget?: unknown }).sourceTarget;
    if (source && source !== map) return;
    const point = findHit(event.latlng);
    if (!point) return;
    const style = styles.get(point)!;
    const entry = point.entry;
    const name = entry.settlement_name || entry.community_name || "Mapped place";
    const popup = options.popup?.(point, style) ?? `<div style="font:12px system-ui;min-width:210px">
      <div style="font-weight:750;font-size:14px;margin-bottom:2px">${esc(name)}</div>
      <div style="color:#52606D">${esc(entry.ward || "Ward not recorded")} · ${esc(point.lgaName)} · ${esc(entry.state || point.state)}</div>
      <div style="margin:7px 0;padding:5px 7px;border-left:4px solid #1AA3E6;background:#F2F4F5">${esc(style.label)}</div>
      <table style="width:100%;font-size:11px;line-height:1.75">
        <tr><td>Population</td><td style="text-align:right;font-weight:700">${Number(entry.estimated_total_population) > 0 ? esc(Number(entry.estimated_total_population).toLocaleString()) : "Not recorded"}</td></tr>
        <tr><td>5 km neighbourhood density</td><td style="text-align:right">${esc(Math.round(point.density).toLocaleString())} / km²</td></tr>
        <tr><td>GPS</td><td style="text-align:right">${esc(point.lat.toFixed(5))}, ${esc(point.lng.toFixed(5))}</td></tr>
      </table>
      <div style="margin-top:6px;color:#52606D;font-size:10px">Continuous heat uses nearby records and is confined to ${esc(point.lgaName)} LGA.</div>
    </div>`;
    L.popup({ maxWidth: 320 }).setLatLng(event.latlng).setContent(popup).openOn(map);
    options.onPointClick?.(point);
  };

  map.on("click", onClick);
  map.on("moveend zoomend resize", reset);
  reset();

  return () => {
    removed = true;
    if (frame) L.Util.cancelAnimFrame(frame);
    map.off("click", onClick);
    map.off("moveend zoomend resize", reset);
    unregister();
    canvas.remove();
    scratch.width = scratch.height = 0;
    map.attributionControl?.removeAttribution(attribution);
  };
}
