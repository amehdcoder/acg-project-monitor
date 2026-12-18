import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureEyeGps, EyeGpsError, eyeGpsFailureMessage } from "../gpsCapture";

type Ok = (p: GeolocationPosition) => void; type Bad = (e: GeolocationPositionError) => void;
function fakeGeo() {
  const g = { watch: null as Ok | null, watchErr: null as Bad | null, once: null as Ok | null, onceErr: null as Bad | null, cleared: 0,
    watchPosition(ok: Ok, bad: Bad) { g.watch = ok; g.watchErr = bad; return 7; },
    getCurrentPosition(ok: Ok, bad: Bad) { g.once = ok; g.onceErr = bad; },
    clearWatch() { g.cleared++; } };
  return g;
}
const pos = (accuracy: number, lat = 11.75) => ({ coords: { latitude: lat, longitude: 9.33, accuracy }, timestamp: Date.now() } as GeolocationPosition);
const err = (code: number) => ({ code } as GeolocationPositionError);

describe("Eye reporting GPS capture", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-18T10:00:00Z")); });
  afterEach(() => vi.useRealTimers());

  it("finishes at once on a precise fix and stops listening", async () => {
    const geo = fakeGeo(); const seen: number[] = [];
    const run = captureEyeGps({ geolocation: geo, onProgress: (g) => seen.push(g.accuracy) });
    geo.watch!(pos(12));
    await expect(run).resolves.toMatchObject({ lat: 11.75, lng: 9.33, accuracy: 12 });
    expect(seen).toEqual([12]); expect(geo.cleared).toBe(1);
  });

  it("reports a coarse fix immediately, keeps the most precise one and settles after the wait", async () => {
    const geo = fakeGeo(); const seen: number[] = [];
    const run = captureEyeGps({ geolocation: geo, onProgress: (g) => seen.push(g.accuracy) });
    geo.once!(pos(900)); geo.watch!(pos(140)); geo.watch!(pos(400));
    expect(seen).toEqual([900, 140]);
    vi.advanceTimersByTime(12_000);
    await expect(run).resolves.toMatchObject({ accuracy: 140 });
  });

  it("survives a high-accuracy timeout by using the network position", async () => {
    const geo = fakeGeo();
    const run = captureEyeGps({ geolocation: geo });
    geo.watchErr!(err(3)); geo.watchErr!(err(2));
    vi.advanceTimersByTime(20_000);
    geo.once!(pos(1500));
    await expect(run).resolves.toMatchObject({ accuracy: 1500 });
  });

  it("uses a recent fix the app already holds, and ignores a stale one", async () => {
    const geo = fakeGeo();
    await expect(captureEyeGps({ geolocation: geo, warmFix: () => ({ lat: 12, lng: 9, accuracy: 8, timestamp: Date.now() - 30_000 }) }))
      .resolves.toMatchObject({ lat: 12, accuracy: 8, captured_at: "2026-12-18T09:59:30.000Z" });
    expect(geo.watch).toBeNull();
    const stale = captureEyeGps({ geolocation: geo, warmFix: () => ({ lat: 12, lng: 9, accuracy: 8, timestamp: Date.now() - 3_600_000 }) });
    geo.watch!(pos(20, 11.9));
    await expect(stale).resolves.toMatchObject({ lat: 11.9 });
  });

  it("fails clearly when refused, unsupported or nothing arrives, and never invents a location", async () => {
    const geo = fakeGeo();
    const refused = captureEyeGps({ geolocation: geo }); geo.watchErr!(err(1));
    await expect(refused).rejects.toMatchObject({ reason: "denied" });
    await expect(captureEyeGps({ geolocation: null })).rejects.toBeInstanceOf(EyeGpsError);
    const silent = captureEyeGps({ geolocation: geo }); const caught = silent.catch((e) => e);
    vi.advanceTimersByTime(45_000);
    expect(await caught).toMatchObject({ reason: "timeout" });
    expect(eyeGpsFailureMessage("denied", true)).toMatch(/own browser tab/);
    expect(eyeGpsFailureMessage("denied", false)).toMatch(/permission was denied/);
  });

  it("stops when cancelled", async () => {
    const geo = fakeGeo(); const stop = new AbortController(); const seen: number[] = [];
    const run = captureEyeGps({ geolocation: geo, signal: stop.signal, onProgress: (g) => seen.push(g.accuracy) }); const caught = run.catch((e) => e.name);
    stop.abort(); geo.watch?.(pos(5));
    expect(await caught).toBe("AbortError"); expect(seen).toEqual([]); expect(geo.cleared).toBe(1);
  });
});
