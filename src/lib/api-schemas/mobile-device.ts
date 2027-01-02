// Account-free access on the phone: a collector joins one project with its QR code or project code (and PIN when
// the project has one) plus a name for the phone, exactly as on the web's Join your project page. The phone then
// holds a device token instead of an account. The wording of what can go wrong lives here, so every screen and
// every reply says it the same way.
import { z } from "zod/v4";

import { repeatReasonText } from "@/lib/microplanning/repeatEntry";

import { MobileForm } from "./mobile";
import { MicroplanForm } from "./mobile-microplan";

/** The opaque token a joined phone holds; the server keeps only its hash. */
export const DeviceToken = z.string().min(32).max(200);

/** A form as a joined phone keeps it. Purpose-built forms carry their own id (`special-<code>-<project>`). */
export const DeviceForm = MobileForm.extend({ id: z.string() });

export const DeviceWorkspace = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  /** The collector or device name given when joining; it is saved with every entry. */
  label: z.string(),
  access: z.object({
    forms: z.boolean(),
    cases: z.boolean(),
    seeclear: z.boolean(),
    microplanning: z.boolean(),
    eyeReporting: z.boolean(),
  }),
  /** Every form this phone may fill in, whole, so all of them can be kept for use without signal. */
  forms: z.array(DeviceForm),
  microplan: MicroplanForm.nullable(),
  syncedAt: z.iso.datetime({ offset: true }),
});
export type DeviceWorkspaceShape = z.input<typeof DeviceWorkspace>;

/** The web's own wording for a join that did not work (src/pages/JoinProject.tsx). */
const JOIN: Record<string, string> = {
  invalid_code: "That project code was not recognised.",
  invalid_pin: "That PIN is not correct for this project.",
  code_expired: "This project code has expired. Ask your supervisor for a new one.",
  too_many_attempts: "Too many attempts. Please wait a few minutes and try again.",
  invalid_input: "Please enter the project code and a name for this device.",
};
export const joinProblem = (code: unknown): string => JOIN[String(code ?? "")] ?? "Could not join this project. Please try again.";

export const ACCESS_ENDED = "This phone's access to the project has ended. Ask your supervisor for the project code and join again; everything saved on this phone is kept.";

/** Why the server would not take an entry from a joined phone, in plain words. */
const COLLECT: Record<string, string> = {
  collection_not_allowed: "This project is not accepting entries from joined phones at the moment. Ask your supervisor.",
  collection_account_missing: "This project's account-free access is not fully set up yet. Ask your supervisor to finish it, then send again.",
  forms_not_allowed: "This project no longer accepts forms from joined phones. Ask your supervisor.",
  form_not_in_project: "This form belongs to another project, so a joined phone cannot send it. Ask your supervisor.",
  seeclear_not_allowed: "This project no longer accepts the See Clear checklist from joined phones. Ask your supervisor.",
  microplanning_not_allowed: "This project no longer accepts Geo Microplanning entries from joined phones. Ask your supervisor.",
  eye_reporting_not_enabled: "Eye Health daily reporting is not switched on for this project. Ask your supervisor.",
  geography_outside_project: "That State, LGA or Ward is outside the places this project works in.",
  required_fields_missing: "State, LGA, Ward, FLHF and Community are required.",
  duplicate_facility_day: "A report for this facility and day has already been sent. A correction is made from a signed-in account.",
  record_id_conflict: "This entry was already sent from another phone.",
  invalid_eye_report: "The report needs its facility and its date.",
  invalid_patient_screening: "Each screened patient needs a name or initials, and the report its facility and date.",
};
export const collectProblem = (reason: unknown): string => COLLECT[String(reason ?? "")] ?? repeatReasonText(String(reason ?? "")) ?? "The server did not accept this entry.";
