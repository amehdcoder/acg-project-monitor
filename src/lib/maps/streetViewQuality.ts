// Source: Google Maps Platform Code Assist
/// <reference types="google.maps" />
/** Detail zoom changes field of view; Google alone selects native tile quality. */
export const STREET_VIEW_NORMAL_ZOOM = 1;
export const STREET_VIEW_DETAIL_ZOOM = 4;

export function streetViewLookup(lat: number, lng: number): google.maps.StreetViewLocationRequest {
  return { location: { lat, lng }, radius: 50, preference: "nearest", sources: ["outdoor"] };
}

export function streetViewQualityOptions(heading: number): google.maps.StreetViewPanoramaOptions {
  return {
    pov: { heading, pitch: 0 }, zoom: STREET_VIEW_NORMAL_ZOOM,
    addressControl: false, showRoadLabels: false,
    motionTracking: false, motionTrackingControl: false,
    enableCloseButton: false, fullscreenControl: false,
    imageDateControl: true, linksControl: true, panControl: true,
    scrollwheel: true, zoomControl: true, visible: true,
  };
}

export function streetViewDetailZoom(hd: boolean): number {
  return hd ? STREET_VIEW_DETAIL_ZOOM : STREET_VIEW_NORMAL_ZOOM;
}

/** Only reveal a current, ready lookup; this does not claim tile completion. */
export function queueStreetViewReveal(signal: AbortSignal, isReady: () => boolean, reveal: () => void): () => void {
  let frame = 0;
  const cancel = () => { cancelAnimationFrame(frame); signal.removeEventListener("abort", cancel); };
  if (signal.aborted) return cancel;
  signal.addEventListener("abort", cancel, { once: true });
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      cancel();
      if (!signal.aborted && isReady()) reveal();
    });
  });
  return cancel;
}