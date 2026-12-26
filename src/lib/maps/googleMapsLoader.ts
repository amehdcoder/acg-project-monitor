/// <reference types="google.maps" />
/** One authorized, callback-driven loader shared by every Google map viewer. */
let googleMapsPromise: Promise<void> | null = null;
const GOOGLE_MAPS_READY_CALLBACK = "__amehnitiesManagedMapsReady";
export let googleMapsAuthFailed = false;
export const GOOGLE_MAPS_AUTH_FAILED_EVENT = "google-maps-auth-failed";
let rejectPending: ((error: Error) => void) | null = null;

if (typeof window !== "undefined") {
  (window as unknown as { gm_authFailure?: (() => void) | undefined }).gm_authFailure = () => {
    googleMapsAuthFailed = true;
    rejectPending?.(new Error("Google Maps access was rejected"));
    window.dispatchEvent(new Event(GOOGLE_MAPS_AUTH_FAILED_EVENT));
  };
}

export function managedGoogleMapsUrl(key: string, channel: string): string {
  if (!key.trim()) throw new Error("Google Maps connection unavailable");
  const params = new URLSearchParams({ key, v: "weekly", loading: "async", callback: GOOGLE_MAPS_READY_CALLBACK, channel: channel || "gmp_lovable_agentskills_v1" });
  return `https://maps.googleapis.com/maps/api/js?${params}`;
}

export function loadGoogleMaps(): Promise<void> {
  if (googleMapsAuthFailed) return Promise.reject(new Error("Google Maps access was rejected"));
  if (googleMapsPromise) return googleMapsPromise;
  if (window.google?.maps?.StreetViewPanorama) return Promise.resolve();
  // Never reuse the legacy GOOGLE_API_KEY: the managed browser key has the
  // correct website restrictions for preview/published Maps JavaScript views.
  let url: string;
  try { url = managedGoogleMapsUrl(import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] || "", import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"] || ""); }
  catch (error) { return Promise.reject(error); }
  googleMapsPromise = new Promise<void>((resolve, reject) => {
    const host = window as unknown as Record<string, unknown>;
    const script = document.createElement("script");
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true; clearTimeout(timer); delete host[GOOGLE_MAPS_READY_CALLBACK]; rejectPending = null;
      if (error) { script.remove(); googleMapsPromise = null; reject(error); }
      else resolve();
    };
    const timer = window.setTimeout(() => finish(new Error("Google Maps loading timed out")), 10000);
    rejectPending = error => finish(error);
    host[GOOGLE_MAPS_READY_CALLBACK] = () => {
      if (googleMapsAuthFailed || !window.google?.maps?.StreetViewPanorama) finish(new Error("Google Maps unavailable"));
      else finish();
    };
    script.src = url;
    script.async = true;
    script.dataset["googleMapsLoader"] = "1";
    script.onerror = () => finish(new Error("Failed to load Google Maps"));
    document.head.appendChild(script);
  });
  return googleMapsPromise;
}