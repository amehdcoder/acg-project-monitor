import { loadNigeriaAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import {
  analyseChecklistLocations,
  enrichChecklistLocationAudit,
  type ChecklistLocationAuditInput,
} from "@/lib/isc/checklistLocationAudit";

self.onmessage = async (event: MessageEvent<ChecklistLocationAuditInput[]>) => {
  try {
    const boundaries = await loadNigeriaAdminBoundaries();
    const initial = analyseChecklistLocations(event.data, boundaries.lgas.features, boundaries.states.features);
    const report = initial.findings.length
      ? await enrichChecklistLocationAudit(initial)
      : initial;
    self.postMessage({ report });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Unable to audit map locations." });
  }
};
