/**
 * MDA Lens — scoped access configuration for the two MDA field-operations pages.
 *
 * An admin can switch the lens on for any user, then choose exactly which tabs
 * of the Geo Microplanning page and the Integrated Supervisory Checklist page
 * that user may open, and which States / LGAs their data is filtered to.
 */

export interface MdaLensGrant {
  user_id: string;
  enabled: boolean;
  microplan_tabs: string[];
  supervisory_tabs: string[];
  states: string[];
  lgas: string[];
  wards: string[];
  project_ids: string[];
  effective_project_ids?: string[] | undefined;
  campaign_types: string[];
  can_export: boolean;
}

export const MICROPLAN_TABS = [
  { id: "list", label: "Planning" },
  { id: "medicine", label: "Medicine" },
  { id: "coverage", label: "Coverage" },
  { id: "reconciliation", label: "Reconciliation" },
  { id: "gaps", label: "Gaps" },
  { id: "map", label: "Map" },
  { id: "routes", label: "Routes" },
  { id: "historical", label: "Historical" },
  { id: "summary", label: "Summary" },
] as const;

export const SUPERVISORY_TABS = [
  { id: "checklist", label: "Checklist Dashboard" },
  { id: "records", label: "Raw Kobo Data" },
  { id: "studio", label: "Dashboard Studio" },
  { id: "reconciliation", label: "Medicine Accountability" },
] as const;

export const MICROPLAN_TAB_IDS = MICROPLAN_TABS.map((t) => t.id) as unknown as string[];
export const SUPERVISORY_TAB_IDS = SUPERVISORY_TABS.map((t) => t.id) as unknown as string[];

/** Page ids the lens unlocks in the sidebar / route guard. */
export const LENS_PAGE_IDS = ["microplanning", "integrated-supervisory", "integrated-supervisory-raw"];

/** Tabs a lens-only (non-admin) user is allowed to land on. */
export const LENS_ALLOWED_TABS = ["microplanning", "integrated-supervisory"];

/**
 * Route guard for lens users: returns the tab that must be shown for a
 * requested tab. Any other destination — including one reached by direct
 * navigation (`?tab=users`) — is redirected back into the granted pages.
 */
export function enforceLensTab(requestedTab: string, canOpenMicroplanning: boolean): string {
  if (LENS_ALLOWED_TABS.includes(requestedTab)) return requestedTab;
  return canOpenMicroplanning ? "microplanning" : "integrated-supervisory";
}


/**
 * Tolerant comparison key: Kobo/microplan rows store geography in many shapes
 * ("Kano", "kano", "c__kano", "Kano|Dala", "state_kano_01", "Dala LGA").
 * We compare on the last hierarchy segment, without code prefixes, spacing or
 * punctuation, so an admin's plain "Kano" grant always matches the data.
 */
export { rowInLensScope, projectInLensScope, campaignInLensScope, readKoboCampaign, readKoboGeo, readKoboProject } from "../../../supabase/functions/_shared/mdaLensScope";

export function lensCanExport(lensEnabled: boolean, lens: MdaLensGrant | null, ordinaryPermission: boolean): boolean {
  return lensEnabled ? lens?.can_export === true : ordinaryPermission;
}
