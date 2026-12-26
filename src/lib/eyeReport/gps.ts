export interface EyeGps { lat: number; lng: number; accuracy: number; captured_at: string }

export function normEyeGps(raw: unknown): EyeGps | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (typeof p["lat"] !== "number" || !Number.isFinite(p["lat"]) || Math.abs(p["lat"]) > 90 ||
    typeof p["lng"] !== "number" || !Number.isFinite(p["lng"]) || Math.abs(p["lng"]) > 180 ||
    typeof p["accuracy"] !== "number" || !Number.isFinite(p["accuracy"]) || p["accuracy"] < 0 ||
    typeof p["captured_at"] !== "string" || !Number.isFinite(Date.parse(p["captured_at"]))) return null;
  return { lat: p["lat"], lng: p["lng"], accuracy: p["accuracy"], captured_at: p["captured_at"] };
}

export function gpsFromPosition(position: GeolocationPosition): EyeGps | null {
  // Some devices report a missing or implausible fix time; the capture time is then the honest value.
  const now = Date.now();
  const stamp = Number.isFinite(position.timestamp) && position.timestamp > 0 && Math.abs(now - position.timestamp) < 86_400_000 * 366 * 50 && position.timestamp - now < 86_400_000 ? position.timestamp : now;
  return normEyeGps({ lat: position.coords.latitude, lng: position.coords.longitude,
    accuracy: Number.isFinite(position.coords.accuracy) && position.coords.accuracy >= 0 ? position.coords.accuracy : 9999, captured_at: new Date(stamp).toISOString() });
}

/**
 * The reporting GPS location is mandatory on a daily facility report. The one exception is editing a
 * report saved before GPS was captured: it keeps saving without one, so no location is invented for it.
 */
export function eyeGpsRequired(input: { isNew: boolean; savedGps: unknown }): boolean {
  return input.isNew || normEyeGps(input.savedGps) !== null;
}
export const EYE_GPS_REQUIRED_MESSAGE = "Capture the reporting GPS location before saving this report.";
