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
  /** Register a community-directed distributor under a facility. Absent from older servers. */
  registerCdd: z.boolean().optional(),
  /** Refer a person to another registered facility. Absent from older servers. */
  refer: z.boolean().optional(),
  /** Livelihood: fill in the vulnerability assessment, record a home verification, decide who is not selected. Absent from older servers. */
  assessLivelihood: z.boolean().optional(),
  verifyLivelihood: z.boolean().optional(),
  manageLivelihood: z.boolean().optional(),
});
export type RecordsAccessShape = z.infer<typeof RecordsAccess>;

export interface AccessFacts {
  admin: boolean;
  /** The person's effective permissions on the project's team register; null when they are not on it. */
  permissions: Record<string, unknown> | null;
  /** Facilities of the project the person may record at. */
  facilityCount: number;
  /** A facility focal person who is not an administrator: the database keeps them out of Livelihood. */
  facilityStaff?: boolean | undefined;
  /** Facilities the person manages. The database lets facility staff register people only at one of these. */
  managedFacilityCount?: number | undefined;
}

/**
 * The web app's rule (`useMyTeamPermissions`, `programme_action_allowed`): administrators and people who are not
 * on the project's team register keep everything; a listed member has only what is ticked, minus hidden pages.
 */
export function resolveAccess({ admin, permissions, facilityCount, facilityStaff, managedFacilityCount }: AccessFacts): RecordsAccessShape {
  const listed = !admin && permissions !== null;
  const can = (key: string) => !listed || permissions?.[key] === true;
  const hiddenRaw = listed ? permissions?.["hidden_views"] : null;
  const hidden = new Set(Array.isArray(hiddenRaw) ? hiddenRaw.filter((item): item is string => typeof item === "string") : []);
  const viewRecords = can("view_records") && !hidden.has("records");
  return {
    viewRecords,
    // Facility staff who only record at their facility cannot add people to its register.
    register: can("edit_records") && (!facilityStaff || (managedFacilityCount ?? 0) > 0),
    recordService: can("record_services"),
    workLists: can("view_records") && !hidden.has("followups"),
    documentFollowUp: can("home_visits"),
    // The web offers "Create referral" to whoever may record services.
    refer: can("record_services"),
    assessLivelihood: !facilityStaff && can("assess_livelihood"),
    verifyLivelihood: !facilityStaff && can("verify_livelihood"),
    manageLivelihood: !facilityStaff && can("manage_livelihood"),
    // The web offers "Register CDD" to whoever manages CDDs and may record at a facility.
    registerCdd: facilityCount > 0 && !hidden.has("casesearch") && can("manage_cdds"),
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

/** How soon a referred person should be seen; mirrors the web `URGENCY_OPTIONS`. */
export const REFERRAL_URGENCIES = [
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
  { value: "emergency", label: "Emergency" },
] as const;

export const FACILITY_TYPE_LABEL: Record<string, string> = {
  phc: "Primary Health Centre",
  secondary: "Secondary Health Facility",
  tertiary: "Tertiary Health Facility",
};

export const MobileReferral = z.object({
  id: z.uuid(),
  referredTo: z.string(),
  reason: z.string().nullable(),
  referralDate: z.string(),
  status: z.string(),
});

/** What the referral form offers in one project. */
export const ReferralSetup = z.object({
  reasons: z.array(z.string()),
  urgencies: z.array(z.object({ value: z.string(), label: z.string() })),
  facilities: z.array(z.object({ id: z.uuid(), name: z.string(), detail: z.string().nullable() })),
  /** Programme areas this person may link a referral to. */
  areas: z.array(z.object({ key: z.string(), label: z.string() })),
  /** Facility staff must say which programme area a referral is for; for everyone else it is optional. */
  areaRequired: z.boolean(),
});

/** Programme areas facility staff work in; mirrors the database rule `focal_component_allowed`. */
export const FACILITY_STAFF_AREAS = ["eye", "ntd", "mental"];

/**
 * The case number carried by a scanned patient card or typed by hand. The card's QR code holds a link ending in
 * `?case=<case number>`; its barcode holds the case number itself. Mirrors the web `caseIdFromScan`.
 */
export function caseIdFromScan(text: string): string {
  const trimmed = text.trim();
  const match = /[?&]case=([^&#\s]+)/i.exec(trimmed);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1].replace(/\+/g, " ")).trim();
    } catch {
      return match[1].trim();
    }
  }
  return trimmed;
}

/** A case number is letters, digits and a few separators; anything else cannot be one. */
export const looksLikeCaseId = (value: string): boolean => /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$/.test(value);

/** Where a new registration may be placed. Facility staff must name one of the facilities they manage. */
export const RegistrationSetup = z.object({
  facilities: z.array(z.object({ id: z.uuid(), name: z.string() })),
  facilityRequired: z.boolean(),
});
