import { loadNigeriaAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import {
  analyseChecklistLocations,
  enrichChecklistLocationAudit,
  finalizeChecklistLocationAudit,
  type ChecklistLocationAuditInput,
} from "@/lib/isc/checklistLocationAudit";

self.onmessage = async (event: MessageEvent<ChecklistLocationAuditInput[]>) => {
  try {
    const boundaries = await loadNigeriaAdminBoundaries();
    const initial = analyseChecklistLocations(event.data, boundaries.lgas.features, boundaries.states.features);
    const enriched = initial.findings.length
      ? await enrichChecklistLocationAudit(initial)
      : initial;
    const report = await finalizeChecklistLocationAudit(enriched, event.data);
    self.postMessage({ report });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Unable to audit map locations." });
  }
};
