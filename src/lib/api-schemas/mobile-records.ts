// Beneficiary Records on the phone: the shapes and rules the work lists, follow-ups and case search share.
// Client-safe: no server imports. Outcomes, visitor roles and case-search choices mirror the web app's
// `homeVisits.ts` and `cddCaseSearch.ts`; keep them in step.
import { z } from "zod/v4";

/** The owner's rule: a missed follow-up visit counts as lost to follow-up after this many days. */
export const LOST_AFTER_DAYS = 28;
/** Follow-ups due also lists visits coming up within this many days. */
export const DUE_AHEAD_DAYS = 7;

export const VISIT_OUTCOMES = [
  { value: "seen_rebooked", label: "Seen at home — appointment re-booked", status: null },
  { value: "seen_attended", label: "Seen — already attended the facility", status: null },
  { value: "seen_treated_home", label: "Seen — care given at home", status: null },
  { value: "not_found", label: "Not found at home — call back", status: null },
  { value: "travelled", label: "Travelled — expected back later", status: null },
  { value: "relocated", label: "Has relocated out of the area", status: "transferred" },
  { value: "refused", label: "Declined further care", status: "refused" },
  { value: "deceased", label: "Reported deceased", status: "deceased" },
] as const;

export const VISITOR_ROLES = [
  { value: "cdd", label: "Community directed distributor (CDD)" },
  { value: "focal_person", label: "Facility focal person" },
  { value: "chew", label: "Community health extension worker" },
  { value: "other", label: "Other team member" },
] as const;

export const CASE_CONDITIONS = [
  { value: "lymphoedema", label: "Lymphoedema (swollen limb)" },
  { value: "hydrocoele", label: "Hydrocoele (scrotal swelling)" },
] as const;

export const AFFECTED_SIDES = ["Left leg", "Right leg", "Both legs", "Left arm", "Right arm", "Both arms", "Scrotum", "Breast", "Other"] as const;

export const CASE_STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting clinician",
  confirmed: "Confirmed — awaiting registration",
  not_a_case: "Not a case",
  referred: "Referred — awaiting acceptance",
  registered: "Registered beneficiary",
};

export const outcomeLabel = (value: string): string => VISIT_OUTCOMES.find((item) => item.value === value)?.label ?? value;

/** What the signed-in person may see and record in one project's Beneficiary Records. */
export const RecordsAccess = z.object({
  /** Open the register and people's records. */
  viewRecords: z.boolean(),
  /** Register a new person. */
  register: z.boolean(),
  recordService: z.boolean(),
  /** See follow-ups due, lost to follow-up and people with no services. */
  workLists: z.boolean(),
  documentFollowUp: z.boolean(),
  /** Document a potential case found during CDD case search. */
  caseSearch: z.boolean(),
});
export type RecordsAccessShape = z.infer<typeof RecordsAccess>;

export interface AccessFacts {
  admin: boolean;
  /** The person's effective permissions on the project's team register; null when they are not on it. */
  permissions: Record<string, unknown> | null;
  /** Facilities of the project the person may record at. */
  facilityCount: number;
}

/**
 * The web app's rule (`useMyTeamPermissions`, `programme_action_allowed`): administrators and people who are not
 * on the project's team register keep everything; a listed member has only what is ticked, minus hidden pages.
 */
export function resolveAccess({ admin, permissions, facilityCount }: AccessFacts): RecordsAccessShape {
  const listed = !admin && permissions !== null;
  const can = (key: string) => !listed || permissions?.[key] === true;
  const hiddenRaw = listed ? permissions?.["hidden_views"] : null;
  const hidden = new Set(Array.isArray(hiddenRaw) ? hiddenRaw.filter((item): item is string => typeof item === "string") : []);
  const viewRecords = can("view_records") && !hidden.has("records");
  return {
    viewRecords,
    register: can("edit_records"),
    recordService: can("record_services"),
    workLists: can("view_records") && !hidden.has("followups"),
    documentFollowUp: can("home_visits"),
    caseSearch: facilityCount > 0 && !hidden.has("casesearch") && (can("manage_cdds") || can("confirm_cases") || can("view_records")),
  };
}

/** Programme areas a listed member is limited to; null means every area. */
export function allowedComponents({ admin, permissions }: Pick<AccessFacts, "admin" | "permissions">): string[] | null {
  if (admin || permissions === null) return null;
  const raw = permissions["components"];
  const keys = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string" && !!item) : [];
  return keys.length ? keys : null;
}

export const WorkList = z.enum(["due", "lost", "unserved"]);

export const WorkRow = z.object({
  id: z.uuid(),
  caseId: z.string(),
  fullName: z.string(),
  status: z.string(),
  riskLevel: z.string().nullable(),
  place: z.string().nullable(),
  /** The visit date the person is waiting on. */
  nextDue: z.string().nullable(),
  /** The last day a service was recorded or the person was seen. */
  lastContact: z.string().nullable(),
  serviceCount: z.number(),
});

export const WorkCounts = z.object({ due: z.number(), lost: z.number(), unserved: z.number() });

export const MobileFollowUp = z.object({
  id: z.uuid(),
  visitedOn: z.string().nullable(),
  outcome: z.string().nullable(),
  outcomeLabel: z.string(),
  visitorName: z.string().nullable(),
  nextAppointmentDate: z.string().nullable(),
  notes: z.string().nullable(),
  /** True while the visit is still owed a report. */
  open: z.boolean(),
  dueDate: z.string().nullable(),
});
