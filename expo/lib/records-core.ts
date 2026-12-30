// Beneficiary Records on the phone, as plain rules: what a person may do in a project, the choices a follow-up
// offers, and how a work-list row reads. The choices mirror `src/lib/api-schemas/mobile-records.ts`; keep in step.

export interface RecordsAccess {
  viewRecords: boolean;
  register: boolean;
  recordService: boolean;
  workLists: boolean;
  documentFollowUp: boolean;
  caseSearch: boolean;
  /** Absent on a server that does not offer referrals yet. */
  refer?: boolean | undefined;
  /** Absent on a server that does not offer CDD registration yet. */
  registerCdd?: boolean | undefined;
}

/** Until the project's set-up has been read, and on a server that does not say, nothing is held back. */
export const OPEN_ACCESS: RecordsAccess = { viewRecords: true, register: true, recordService: true, workLists: true, documentFollowUp: true, caseSearch: false };

export type WorkListKey = "due" | "lost" | "unserved";

export const WORK_LISTS: Record<WorkListKey, { title: string; empty: string; emptyDetail: string }> = {
  due: { title: "Follow-ups due", empty: "No follow-ups due", emptyDetail: "People with a visit coming up in the next 7 days, or missed recently, appear here." },
  lost: { title: "Lost to follow-up", empty: "No one lost to follow-up", emptyDetail: "People whose visit was missed long ago with no contact since appear here." },
  unserved: { title: "No services yet", empty: "Everyone has a service", emptyDetail: "People registered without any service recorded appear here." },
};

export const VISIT_OUTCOMES = [
  { value: "seen_rebooked", label: "Seen at home — appointment re-booked", found: true, rebook: true },
  { value: "seen_attended", label: "Seen — already attended the facility", found: true, rebook: true },
  { value: "seen_treated_home", label: "Seen — care given at home", found: true, rebook: true },
  { value: "not_found", label: "Not found at home — call back", found: false, rebook: false },
  { value: "travelled", label: "Travelled — expected back later", found: false, rebook: true },
  { value: "relocated", label: "Has relocated out of the area", found: false, rebook: false },
  { value: "refused", label: "Declined further care", found: true, rebook: false },
  { value: "deceased", label: "Reported deceased", found: false, rebook: false },
] as const;

export const VISITOR_ROLES = [
  { value: "cdd", label: "Community directed distributor (CDD)" },
  { value: "focal_person", label: "Facility focal person" },
  { value: "chew", label: "Community health extension worker" },
  { value: "other", label: "Other team member" },
] as const;

const DAY = 86_400_000;
const dayNumber = (value: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY) : null;
};

/** Whole days from today to a date: negative when it has passed. Null for anything that is not a date. */
export function daysUntil(date: string | null, today: string): number | null {
  if (!date) return null;
  const then = dayNumber(date);
  const now = dayNumber(today);
  return then === null || now === null ? null : then - now;
}

/** A visit date as people say it: "Today", "In 3 days", "Missed 12 days ago". */
export function dueLine(date: string | null, today: string): string | null {
  const days = daysUntil(date, today);
  if (days === null) return null;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days > 1) return `Due in ${days} days`;
  return days === -1 ? "Missed yesterday" : `Missed ${-days} days ago`;
}

/** Every visit and case is located: the reason it cannot be saved without its GPS location; null when it has one. */
export function locationProblem(position: { lat: number; lng: number } | null): string | null {
  return position && Number.isFinite(position.lat) && Number.isFinite(position.lng) ? null : "Capture the GPS location before saving.";
}

/** Reasons a follow-up cannot be saved yet, in the order the form asks; null when it can. */
export function followUpProblem(
  input: { visitedOn: string; outcome: string; visitorRole: string; visitorName: string; actionTaken: string; nextAppointment: string | null },
  today: string,
): string | null {
  if (!input.visitorRole) return "Choose who made the visit.";
  if (!input.visitorName.trim()) return "Enter the name of the person who visited.";
  if (!input.outcome) return "Choose what happened on the visit.";
  // A visit where the person was seen and cared for must say what was done.
  if (needsAction(input.outcome) && !input.actionTaken.trim()) return "Enter the action taken on this visit.";
  if ((daysUntil(input.visitedOn, today) ?? 0) > 0) return "The visit date cannot be in the future.";
  if (input.nextAppointment && input.nextAppointment < input.visitedOn) return "The next appointment cannot be before the visit.";
  return null;
}

/** Whether a follow-up with this outcome must say what was done: the visits where the person was seen. */
export const needsAction = (outcome: string): boolean => outcome.startsWith("seen_");

/** Reasons a potential case cannot be saved yet; null when it can. */
export function caseProblem(
  input: { facilityId: string; fullName: string; sex: string; condition: string; age: string; community: string; searchDate: string },
  today: string,
): string | null {
  if (!input.facilityId) return "Choose the health facility.";
  if (!input.fullName.trim()) return "Enter the person's full name.";
  if (!input.sex) return "Choose the person's sex.";
  if (!input.age.trim()) return "Enter the person's age in years.";
  const age = Number(input.age);
  if (!Number.isInteger(age) || age < 0 || age > 130) return "Enter the age in whole years.";
  if (!input.condition) return "Choose the condition found.";
  if (!input.community.trim()) return "Enter the community or village, so the person can be found again.";
  if ((daysUntil(input.searchDate, today) ?? 0) > 0) return "The date found cannot be in the future.";
  return null;
}

/** Reasons a referral cannot be saved yet; null when it can. */
export function referralProblem(
  input: { toFacilityId: string; urgency: string; referralDate: string; area: string; areaRequired: boolean; clinicalSummary: string },
  today: string,
): string | null {
  if (!input.toFacilityId) return "Choose the facility the person is referred to.";
  if (!input.urgency) return "Choose how urgent the referral is.";
  if (!input.clinicalSummary.trim()) return "Enter a clinical summary for the receiving facility.";
  if (input.areaRequired && !input.area) return "Choose the programme area this referral is for.";
  if ((daysUntil(input.referralDate, today) ?? 0) > 0) return "The referral date cannot be in the future.";
  return null;
}

/**
 * The case number carried by a scanned patient card or typed by hand: the card's QR code holds a link ending in
 * `?case=<case number>`, its barcode the case number itself. Mirrors `caseIdFromScan` on the server.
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

/** Reasons a service cannot be saved yet; null when it can. */
export function serviceProblem(input: { serviceDate: string; result: string }, today: string): string | null {
  if (input.serviceDate > today) return "The service date cannot be in the future.";
  if (!input.result.trim()) return "Enter the result or outcome of the service.";
  return null;
}

/**
 * Registration questions the phone always asks for, whatever the project's set-up says: without them a person
 * cannot be told apart, found again or lawfully recorded.
 */
export const ESSENTIAL_REGISTRATION: readonly string[] = ["full_name", "gender", "sex", "consent_obtained", "state", "lga", "ward", "village"];

/** The registration questions with the essential ones made mandatory; the others keep the project's own setting. */
export function withEssentials<Q extends { name: string | null; required: boolean }>(questions: readonly Q[]): Q[] {
  return questions.map((question) => (question.name && ESSENTIAL_REGISTRATION.includes(question.name) && !question.required ? { ...question, required: true } : question));
}

/** Reasons a CDD cannot be registered yet; null when they can. The web form asks for the name and the facility. */
export function cddProblem(input: { facilityId: string; fullName: string; phone: string; trainingStatus: string; trainedOn: string | null }, today: string): string | null {
  if (!input.facilityId) return "Choose the health facility the CDD works under.";
  if (!input.fullName.trim()) return "Enter the CDD's full name.";
  if (input.phone.trim() && !/^\+?[\d\s-]{7,20}$/.test(input.phone.trim())) return "Enter the phone number in digits only.";
  if (!input.trainingStatus) return "Choose the training status.";
  if (input.trainedOn && (daysUntil(input.trainedOn, today) ?? 0) > 0) return "The date trained cannot be in the future.";
  return null;
}

interface PlaceLevels {
  state: string;
  lga: string;
  ward: string;
}

/**
 * The State, LGA and Ward a chosen facility fills in: only the levels still blank, and an LGA or ward only under
 * the facility's own State and LGA. Mirrors the web's `facilityGeoPatch`.
 */
export function facilityPlaces(facility: { state: string | null; lga: string | null; ward: string | null } | null | undefined, current: PlaceLevels): PlaceLevels {
  if (!facility) return current;
  const next = { ...current };
  if (!current.state.trim() && facility.state) next.state = facility.state;
  const stateAligned = !current.state.trim() || current.state === facility.state;
  if (stateAligned && !current.lga.trim() && facility.lga) next.lga = facility.lga;
  const lgaAligned = !current.lga.trim() || current.lga === facility.lga;
  if (stateAligned && lgaAligned && !current.ward.trim() && facility.ward) next.ward = facility.ward;
  return next;
}
