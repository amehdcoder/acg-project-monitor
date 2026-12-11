import { loadNigeriaAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { analyseChecklistGps, sharedCommunityPoints, type GpsInput } from "@/lib/isc/checklistGpsQuality";

// Keep polygon checks and grouping away from scrolling, filters and rendering.
self.onmessage = async (event: MessageEvent<GpsInput[]>) => {
  try {
    const boundaries = await loadNigeriaAdminBoundaries();
    const report = analyseChecklistGps(event.data, boundaries.lgas.features);
    const sharedPoints = sharedCommunityPoints(event.data);
    self.postMessage({ report, sharedPoints });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Unable to check GPS data." });
  }
};