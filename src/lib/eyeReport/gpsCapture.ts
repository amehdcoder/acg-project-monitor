import { gpsFromPosition, normEyeGps, type EyeGps } from "./gps";

export type EyeGpsFailure = "unsupported" | "denied" | "timeout";
export class EyeGpsError extends Error {
  constructor(public reason: EyeGpsFailure) { super(reason); this.name = "EyeGpsError"; }
}

export interface EyeGpsCaptureOptions {
  geolocation?: Pick<Geolocation, "watchPosition" | "getCurrentPosition" | "clearWatch"> | null | undefined;
  /** A fix the app already holds (shared warm watch); used only when recent. */
  warmFix?: (() => { lat: number; lng: number; accuracy: number; timestamp: number } | null) | undefined;
  /** Called with every fix that improves on the last, so the form can keep it straight away. */
  onProgress?: ((gps: EyeGps) => void) | undefined;
  signal?: AbortSignal | undefined;
  /** Stop as soon as a fix is at least this precise (metres). */
  goodEnoughM?: number | undefined;
  /** After this long, settle for the best fix seen so far. */
  settleMs?: number | undefined;
  /** Give up when nothing at all has arrived by then. */
  timeoutMs?: number | undefined;
  warmMaxAgeMs?: number | undefined;
}

/**
 * One reporting-location capture. A single high-accuracy request with a short timeout fails indoors and on
 * devices without a satellite receiver, so this listens for a stream of fixes, keeps the most precise one,
 * accepts a network-based position as a fallback and reports each improvement as it arrives.
 */
export function captureEyeGps(options: EyeGpsCaptureOptions = {}): Promise<EyeGps> {
  const geo = options.geolocation === undefined ? (typeof navigator !== "undefined" ? navigator.geolocation : null) : options.geolocation;
  const { goodEnoughM = 30, settleMs = 12_000, timeoutMs = 45_000, warmMaxAgeMs = 120_000, onProgress, signal } = options;
  return new Promise<EyeGps>((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
    let best: EyeGps | null = null;
    let done = false, settled = false, denied = false, watchId: number | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanup = () => {
      done = true;
      timers.forEach(clearTimeout);
      if (watchId !== null) { try { geo?.clearWatch(watchId); } catch { /* noop */ } }
      signal?.removeEventListener("abort", onAbort);
    };
    const finish = (gps: EyeGps) => { if (done) return; cleanup(); resolve(gps); };
    const fail = (reason: EyeGpsFailure) => { if (done) return; cleanup(); reject(new EyeGpsError(reason)); };
    function onAbort() { if (done) return; cleanup(); reject(new DOMException("Aborted", "AbortError")); }
    const accept = (gps: EyeGps | null) => {
      if (done || !gps) return;
      if (!best || gps.accuracy < best.accuracy) { best = gps; onProgress?.(gps); }
      if (best.accuracy <= goodEnoughM || settled) finish(best);
    };
    const onError = (failure: GeolocationPositionError) => {
      if (done || failure?.code !== 1) return; // only a refusal is final; "unavailable"/"timeout" keep listening
      denied = true;
      if (best) finish(best); else fail("denied");
    };
    signal?.addEventListener("abort", onAbort);

    const warm = options.warmFix?.();
    if (warm && Date.now() - warm.timestamp <= warmMaxAgeMs && Date.now() - warm.timestamp >= -60_000) {
      accept(normEyeGps({ lat: warm.lat, lng: warm.lng, accuracy: warm.accuracy, captured_at: new Date(warm.timestamp).toISOString() }));
      if (done) return;
    }
    if (!geo) { if (best) finish(best); else fail("unsupported"); return; }

    timers.push(setTimeout(() => { settled = true; if (best) finish(best); }, settleMs));
    timers.push(setTimeout(() => { if (best) finish(best); else fail(denied ? "denied" : "timeout"); }, timeoutMs));
    const onPosition = (position: GeolocationPosition) => accept(gpsFromPosition(position));
    try {
      watchId = geo.watchPosition(onPosition, onError, { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs });
      // Network/Wi-Fi position: arrives quickly and is the only source on devices without a satellite receiver.
      geo.getCurrentPosition(onPosition, onError, { enableHighAccuracy: false, maximumAge: 60_000, timeout: Math.min(15_000, timeoutMs) });
    } catch { if (best) finish(best); else fail("unsupported"); }
  });
}

export function eyeGpsFailureMessage(reason: EyeGpsFailure, embedded: boolean): string {
  if (reason === "denied") return embedded
    ? "Location is blocked inside this embedded preview. Open the app in its own browser tab (or the installed app), allow location access, then capture again."
    : "Location permission was denied. Allow location access for this site in your browser or device settings, then capture again.";
  if (reason === "unsupported") return "Location is unavailable on this device. Use a phone or tablet with location services switched on.";
  return "No GPS fix was received. Switch on location services, move near a window or outdoors, then capture again.";
}
