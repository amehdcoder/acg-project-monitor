import { describe, expect, it, vi } from "vitest";
import L from "leaflet";
import { buildContinuousHeatModel, drawContinuousHeatmap, heatColor, nearestBoundary } from "./continuousHeatmap";
import { isBlankAreaClick } from "./areaMapInteraction";
import type { AdminBoundary } from "./nigeriaAdminBoundaries";

const state = (name: string, coordinates: number[][]): AdminBoundary => ({
  type: "Feature",
  properties: { state: name, state_pcode: name.toUpperCase(), pcode: name.toUpperCase(), center_lat: 11.5, center_lon: 9.5 },
  geometry: { type: "Polygon", coordinates: [[...coordinates, coordinates[0]]] },
});
const lga = (name: string, stateName: string, coordinates: number[][]): AdminBoundary => ({
  ...state(stateName, coordinates),
  properties: { ...state(stateName, coordinates).properties, lga: name },
});
const jigawa = state("Jigawa", [[9, 11], [10, 11], [10, 12], [9, 12]]);
const kano = state("Kano", [[10, 11], [11, 11], [11, 12], [10, 12]]);
const west = lga("West", "Jigawa", [[9, 11], [9.5, 11], [9.5, 12], [9, 12]]);
const east = lga("East", "Jigawa", [[9.5, 11], [10, 11], [10, 12], [9.5, 12]]);

function installCanvasContext() {
  const original = HTMLCanvasElement.prototype.getContext;
  const calls: string[] = [];
  const makeContext = () => new Proxy({ __calls: calls } as Record<string, unknown>, {
    get(target, prop) {
      if (prop in target) return target[prop as string];
      if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => ({ addColorStop: () => undefined });
      if (prop === "getImageData") return (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) });
      return (...args: unknown[]) => {
        calls.push(`${String(prop)}(${args.map((arg) => typeof arg === "string" ? arg : typeof arg).join(",")})`);
        return undefined;
      };
    },
    set(target, prop, value) {
      target[prop as string] = value;
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = ((type: string) => type === "2d" ? makeContext() : null) as unknown as typeof original;
  return { calls, restore: () => { HTMLCanvasElement.prototype.getContext = original; } };
}

const clickEvent = (map: L.Map, lat: number, lng: number, container: HTMLElement) =>
  ({ latlng: L.latLng(lat, lng), sourceTarget: map, originalEvent: { target: container } }) as unknown as L.LeafletMouseEvent;

describe("continuous LGA heatmaps", () => {
  it("uses corrected GPS, assigns one containing LGA and excludes unsafe records", () => {
    const model = buildContinuousHeatModel([
      { id: "a", state: "Jigawa", community_name: "A", community_latitude: 7, community_longitude: 5, community_lat_override: 11.45, community_lng_override: 9.45, estimated_total_population: 500 },
      { id: "b", state: "Jigawa", community_name: "B", settlement_latitude: 11.6, settlement_longitude: 9.6, estimated_total_population: 700 },
      { id: "out", state: "Jigawa", community_name: "Outside", community_latitude: 7, community_longitude: 5 },
      { id: "none", state: "Jigawa", community_name: "No GPS" },
    ], [jigawa], [west, east]);

    expect(model.points).toHaveLength(2);
    expect(model.noGps).toBe(1);
    expect(model.outside).toBe(1);
    expect(model.unassigned).toBe(0);
    expect(model.points.find((point) => point.entry.id === "a")).toMatchObject({ lat: 11.45, lng: 9.45, lgaName: "West" });
    expect(model.points.find((point) => point.entry.id === "b")).toMatchObject({ lgaName: "East" });
  });

  it("uses the nearest LGA only for boundary-precision GPS and otherwise omits the point", () => {
    expect(nearestBoundary([west.geometry, east.geometry], 11.5, 9.5001)).toBe(0);
    const model = buildContinuousHeatModel([
      { id: "near", state: "Jigawa", community_latitude: 11.5, community_longitude: 9.5001 },
      { id: "far", state: "Jigawa", community_latitude: 11.5, community_longitude: 10.2 },
    ], [state("Jigawa", [[8.9, 10.9], [10.3, 10.9], [10.3, 12.1], [8.9, 12.1]])], [west, east]);
    expect(model.points.map((point) => point.entry.id)).toEqual(["near"]);
    expect(model.unassigned).toBe(1);
  });

  it("interpolates the approved low-to-extreme heat ramp", () => {
    expect(heatColor(0)).toEqual([10, 34, 201]);
    expect(heatColor(1)).toEqual([142, 15, 20]);
  });

  it("draws masked canvas heat, not polygons, and retains escaped tooltips", async () => {
    const canvas = installCanvasContext();
    vi.useFakeTimers();
    const container = document.createElement("div");
    container.style.width = "500px";
    container.style.height = "400px";
    document.body.append(container);
    Object.defineProperty(container, "clientWidth", { value: 500, configurable: true });
    Object.defineProperty(container, "clientHeight", { value: 400, configurable: true });
    const map = L.map(container, { zoomAnimation: false }).setView([11.5, 9.25], 10);
    const model = buildContinuousHeatModel([
      { state: "Jigawa", community_name: "<Unsafe>", ward: "Ward", lga: "Wrong label", community_latitude: 11.5, community_longitude: 9.25, estimated_total_population: 100 },
    ], [jigawa], [west, east]);
    const onPointClick = vi.fn();
    const remove = drawContinuousHeatmap(map, model.points, {
      getStyle: () => ({ intensity: 0.8, label: "Hard to reach" }),
      onPointClick,
    });
    await vi.runAllTimersAsync();

    const polygons = Object.values((map as unknown as { _layers: Record<number, L.Layer> })._layers).filter((layer) => layer instanceof L.Polygon);
    expect(polygons).toHaveLength(0);
    expect(map.getPane("continuous-heat")?.style.zIndex).toBe("395");
    expect(canvas.calls.some((call) => call.startsWith("drawImage("))).toBe(true);
    expect(canvas.calls.some((call) => call.startsWith("putImageData("))).toBe(true);
    expect(canvas.calls).toContain("fill(evenodd)");

    let opened = null as L.Popup | null;
    map.on("popupopen", (event: L.PopupEvent) => { opened = event.popup; });
    const point = model.points[0];
    map.fire("click", clickEvent(map, point!.lat, point!.lng, container));
    expect(opened).not.toBeNull();
    expect(opened?.getContent()).toContain("&lt;Unsafe&gt;");
    expect(opened?.getContent()).not.toContain("<Unsafe>");
    expect(opened?.getContent()).toContain("Hard to reach");
    expect(opened?.getContent()).toContain("West LGA");
    expect(onPointClick).toHaveBeenCalledTimes(1);
    expect(isBlankAreaClick(clickEvent(map, point!.lat, point!.lng, container), container, map)).toBe(false);

    remove();
    expect(container.querySelector(".leaflet-heatmap-layer")).toBeNull();
    expect(isBlankAreaClick(clickEvent(map, point!.lat, point!.lng, container), container, map)).toBe(true);
    map.remove();
    container.remove();
    vi.useRealTimers();
    canvas.restore();
  });
});
