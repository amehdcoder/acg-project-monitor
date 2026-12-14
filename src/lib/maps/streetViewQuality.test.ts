import { afterEach, describe, expect, it, vi } from "vitest";
import { streetViewLookup, streetViewQualityOptions, streetViewDetailZoom, queueStreetViewReveal } from "./streetViewQuality";

describe("supported Street View quality", () => {
  it("searches only the nearest outdoor panorama within 50 metres", () => {
    expect(streetViewLookup(12.25, 8.25)).toEqual({ location: { lat: 12.25, lng: 8.25 }, radius: 50, preference: "nearest", sources: ["outdoor"] });
  });
  it("starts at zoom 1 with no address, road labels or motion tracking", () => {
    const options = streetViewQualityOptions(42);
    expect(options).toMatchObject({ zoom: 1, pov: { heading: 42, pitch: 0 }, addressControl: false, showRoadLabels: false, motionTracking: false, motionTrackingControl: false });
    for (const unsupported of ["pixelRatio", "renderer", "tileSize"]) expect(options).not.toHaveProperty(unsupported);
  });
  it("switches detail zoom back to the original normal view", () => {
    expect(streetViewDetailZoom(true)).toBe(4);
    expect(streetViewDetailZoom(false)).toBe(1);
  });
});

describe("cancellable panorama readiness", () => {
  afterEach(() => vi.useRealTimers());
  it("waits two rendering frames and only reveals a ready lookup", () => {
    vi.useFakeTimers();
    const show = vi.fn(), signal = new AbortController().signal;
    queueStreetViewReveal(signal, () => true, show);
    vi.advanceTimersToNextFrame(); expect(show).not.toHaveBeenCalled();
    vi.advanceTimersToNextFrame(); expect(show).toHaveBeenCalledTimes(1);
  });
  it("does not reveal an unavailable lookup", () => {
    vi.useFakeTimers();
    const show = vi.fn();
    queueStreetViewReveal(new AbortController().signal, () => false, show);
    vi.advanceTimersToNextFrame(); vi.advanceTimersToNextFrame();
    expect(show).not.toHaveBeenCalled();
  });
  it("cancels pending frames on close, abort or replacement", () => {
    vi.useFakeTimers();
    const show = vi.fn(), controller = new AbortController();
    queueStreetViewReveal(controller.signal, () => true, show);
    vi.advanceTimersToNextFrame(); controller.abort();
    const cancel = queueStreetViewReveal(new AbortController().signal, () => true, show);
    cancel(); vi.advanceTimersToNextFrame(); vi.advanceTimersToNextFrame();
    expect(show).not.toHaveBeenCalled();
  });
});