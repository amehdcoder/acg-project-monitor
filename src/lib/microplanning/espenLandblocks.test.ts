import { describe, expect, it, vi } from "vitest";
import L from "leaflet";
import { buildEspenLandblockModel, drawEspenLandblocks } from "./espenLandblocks";
import { isBlankAreaClick } from "./areaMapInteraction";
import type { AdminBoundary } from "./nigeriaAdminBoundaries";

const state = (name: string, coordinates: number[][]): AdminBoundary => ({
  type: "Feature",
  properties: { state: name, state_pcode: name.toUpperCase(), pcode: name.toUpperCase(), center_lat: 11.5, center_lon: 9.5 },
  geometry: { type: "Polygon", coordinates: [[...coordinates, coordinates[0]]] },
});
const jigawa = state("Jigawa", [[9, 11], [10, 11], [10, 12], [9, 12]]);
const kano = state("Kano", [[10, 11], [11, 11], [11, 12], [10, 12]]);

/**
 * jsdom's canvas has no 2D context, so Leaflet's canvas renderer would draw
 * nothing. A recording no-op context lets the drawing check run for real.
 */
function installCanvasContext() {
  const original = HTMLCanvasElement.prototype.getContext;
  const calls: string[] = [];
  const makeContext = () =>
    new Proxy({ __calls: calls } as Record<string, unknown>, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        if (prop === "getLineDash") return () => [];
        if (prop === "measureText") return () => ({ width: 0 });
        if (prop === "createLinearGradient") return () => ({ addColorStop: () => undefined });
        return (...args: unknown[]) => {
          calls.push(`${String(prop)}(${args.length})`);
          return undefined;
        };
      },
      set(target, prop, value) {
        target[prop as string] = value;
        return true;
      },
    });
  HTMLCanvasElement.prototype.getContext = ((type: string) =>
    type === "2d" ? makeContext() : null) as unknown as typeof original;
  return { calls, restore: () => { HTMLCanvasElement.prototype.getContext = original; } };
}

const clickEvent = (map: L.Map, lat: number, lng: number, container: HTMLElement) =>
  ({ latlng: L.latLng(lat, lng), sourceTarget: map, originalEvent: { target: container } }) as unknown as L.LeafletMouseEvent;

describe("shared ESPEN landblocks", () => {
  it("uses corrected GPS, keeps States separate and reports excluded records", () => {
    const model = buildEspenLandblockModel([
      { id: "a", state: "Jigawa", community_name: "A", community_latitude: 11.4, community_longitude: 9.4, community_lat_override: 11.45, community_lng_override: 9.45, estimated_total_population: 500 },
      { id: "b", state: "Jigawa", community_name: "B", settlement_latitude: 11.6, settlement_longitude: 9.6, estimated_total_population: 700 },
      { id: "c", state: "Kano", community_name: "C", community_latitude: 11.5, community_longitude: 10.5 },
      { id: "out", state: "Jigawa", community_name: "Outside", community_latitude: 7, community_longitude: 5 },
      { id: "none", state: "Jigawa", community_name: "No GPS" },
    ], [jigawa, kano]);

    expect(model.blocks).toHaveLength(3);
    expect(model.noGps).toBe(1);
    expect(model.outside).toBe(1);
    const first = model.blocks.find((block) => block.entry.id === "a");
    expect(first).toMatchObject({ lat: 11.45, lng: 9.45, state: "Jigawa" });
    expect(first?.areaKm2).toBeGreaterThan(0);
    expect(first?.density).toBeCloseTo(500 / first!.areaKm2, 8);
    expect(model.blocks.find((block) => block.entry.id === "c")?.state).toBe("Kano");
  });

  it("returns no geometry when GPS is absent or outside the recorded State", () => {
    const model = buildEspenLandblockModel([
      { state: "Jigawa", community_name: "No GPS" },
      { state: "Jigawa", community_name: "Wrong State", community_latitude: 11.5, community_longitude: 10.5 },
    ], [jigawa]);
    expect(model.blocks).toEqual([]);
    expect(model.noGps).toBe(1);
    expect(model.outside).toBe(1);
  });

  it("draws solid ESPEN cells and opens their tooltip on click", async () => {
    const canvas = installCanvasContext();
    vi.useFakeTimers();
    const container = document.createElement("div");
    document.body.append(container);
    const map = L.map(container).setView([11.5, 9.5], 10);
    const model = buildEspenLandblockModel([
      { state: "Jigawa", community_name: "<Unsafe>", ward: "Ward", lga: "LGA", community_latitude: 11.5, community_longitude: 9.5, estimated_total_population: 100 },
    ], [jigawa]);
    const onBlockClick = vi.fn();
    const remove = drawEspenLandblocks(map, model.blocks, {
      getStyle: () => ({ fillColor: "#0A22C9", label: "Accessible" }),
      onBlockClick,
    });
    await vi.runAllTimersAsync();

    const paths = Object.values((map as unknown as { _layers: Record<number, L.Layer> })._layers).filter((layer) => layer instanceof L.Polygon) as L.Polygon[];
    expect(paths).toHaveLength(1);
    expect(paths[0].options.fillColor).toBe("#0A22C9");
    expect(paths[0].options.fillOpacity).toBe(0.9);
    expect(canvas.calls.some((call) => call.startsWith("fill("))).toBe(true);
    expect(map.getPane("espen-landblocks")?.style.zIndex).toBe("395");

    // Clicking the land block opens its own tooltip with escaped content.
    let opened: L.Popup | null = null;
    map.on("popupopen", (event: L.PopupEvent) => { opened = event.popup; });
    const block = model.blocks[0];
    map.fire("click", clickEvent(map, block.lat, block.lng, container));
    expect(opened).not.toBeNull();
    expect(opened?.getContent()).toContain("&lt;Unsafe&gt;");
    expect(opened?.getContent()).not.toContain("<Unsafe>");
    expect(opened?.getContent()).toContain("Accessible");
    expect(opened?.getLatLng()).toMatchObject({ lat: block.lat, lng: block.lng });
    expect(onBlockClick).toHaveBeenCalledTimes(1);

    // Clicking outside every land block opens no tooltip and stays inspectable.
    map.closePopup();
    opened = null;
    map.fire("click", clickEvent(map, 11.05, 9.05, container));
    expect(opened).toBeNull();
    expect(onBlockClick).toHaveBeenCalledTimes(1);

    // Stacked boundary canvases must not swallow the land block tooltip.
    expect(isBlankAreaClick(clickEvent(map, block.lat, block.lng, container), container, map)).toBe(false);
    expect(isBlankAreaClick(clickEvent(map, 11.05, 9.05, container), container, map)).toBe(true);

    remove();
    expect(map.hasLayer(paths[0])).toBe(false);
    // Removal releases the area hit-test so plain ground is inspectable again,
    // and the tooltip can no longer be opened.
    expect(isBlankAreaClick(clickEvent(map, block.lat, block.lng, container), container, map)).toBe(true);
    opened = null;
    map.fire("click", clickEvent(map, block.lat, block.lng, container));
    expect(opened).toBeNull();
    expect(canvas.calls.some((call) => call.startsWith("clearRect("))).toBe(true);

    map.remove();
    container.remove();
    vi.useRealTimers();
    canvas.restore();
  });
});
