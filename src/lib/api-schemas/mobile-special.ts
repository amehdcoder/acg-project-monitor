// The purpose-built ("special") forms as the mobile app fills them in: Bloomberg School Enrolment Validation, the
// Jigawa (BMZ) Eye Health Monitoring Checklist, the SARMAAN ACSM & MDA Supervision Checklist and the four SARMAAN
// ACSM indicator (SAIRF) activity forms. Each mirrors its web filler (src/components/Bloomberg, BMZ, Sarmaan, IRF)
// and saves the very same row: keep the two in step.
// Installed phone builds depend on these shapes: change them additively (see the expo-backend-api skill).
import { z } from "zod/v4";

import { ALL_CLASSES, JSS_CLASSES, MISSING_LOCATION_LABEL, normalizeMissingLabel, NOT_FOUND_REASONS, OPERATIONAL_STATUS, PRIMARY_CLASSES, SSS_CLASSES, BLOOMBERG_FORM_DESC, BLOOMBERG_FORM_NAME, type ClassDef } from "@/lib/bloomberg/definition";
import { AVAIL_OPTIONS, BMZ_FORM_DESC, BMZ_FORM_NAME, CADRE_OPTIONS, CHALLENGE_ITEMS, computeCompliance, PRIMARY_ACTIVITIES, readinessBand, REFRESHER_OPTIONS, SEX_OPTIONS } from "@/lib/bmz/definition";
import {
  ACSM_CATEGORIES,
  ACSM_FORM_DESC,
  ACSM_FORM_NAME,
  ACSM_INDICATORS,
  ALL_INDICATORS as ACSM_ALL,
  categoryOfIndicator,
  computeAchievement,
  DATA_SOURCES as ACSM_SOURCES,
  DISAGG_DIMENSIONS,
  findIndicator as findAcsmIndicator,
  INDICATOR_LEVELS as ACSM_LEVELS,
  REPORTING_LEVELS,
  statusFromAchievement,
  type AcsmCategory,
} from "@/lib/acsm/definition";
import {
  AGE_BANDS,
  combineArms,
  MONTHS,
  EYE_REPORT_NAME,
  LENS_TYPES,
  normCsom,
  normSummary,
  REFER_IN,
  REFER_OUT,
  SCREEN_ITEMS,
  SURGERY_ITEMS,
  sumMF,
  validateReport,
  wgAgeIssues,
  wgPwdByAge,
  type EyeAttachment,
} from "@/lib/eyeReport/definition";
import { normalizeFormTheme } from "@/lib/formTheme";
import { buildWgRecord, WG_DOMAINS, WG_LEVELS, wgComplete, type WgAnswers, type WgLevel } from "@/lib/programmeModule/washingtonGroup";
import {
  ALL_INDICATORS as SBC_ALL,
  COMMUNICATION_CHANNELS,
  DATA_SOURCES as SBC_SOURCES,
  ENGAGEMENT_TYPES,
  findIndicator as findSbcIndicator,
  INDICATOR_LEVELS as SBC_LEVELS,
  REACH_TYPES,
  SBC_CATEGORIES,
  SBC_FORM_DESC,
  SBC_FORM_NAME,
  SBC_INDICATORS,
  STAKEHOLDER_TYPES,
  type SbcCategory,
} from "@/lib/sbc/definition";
import { ACCEPTANCE_LEVELS, getCategoryForm, IRF_CATEGORY_FORMS, MINISTRY_DEPARTMENTS, OTHER_OPTION, type IrfCategoryField, type IrfCategoryForm } from "@/lib/irf/categoryForms";
import { getReportingMonthOptions } from "@/lib/irf/reportingMonths";
import {
  CHALLENGE_OPTIONS as SEECLEAR_CHALLENGES,
  computeScores,
  EQUIP_STATUS_META,
  EQUIPMENT_ITEMS,
  EVIDENCE_SLOTS as SEECLEAR_EVIDENCE,
  FACILITY_LEVELS,
  FUNCTIONAL_STATUS,
  GENERAL_QUESTIONS,
  HR_QUESTIONS,
  INFRA_QUESTIONS,
  OWNERSHIP_TYPES,
  RECOMMENDATION_OPTIONS,
  SEECLEAR_FORM_DESC,
  SEECLEAR_FORM_NAME,
  type EquipAnswers,
  type EquipStatus,
  type YesNoAnswers,
  type YesNoQ,
} from "@/lib/seeclear/definition";
import {
  ACSM_FIELD,
  ANNOUNCEMENT_CONTENT_ITEMS,
  AWARENESS_COLUMNS,
  AWARENESS_SAMPLE_SIZE,
  DOCUMENTATION_ITEMS,
  DRUG_ITEMS,
  ELIGIBILITY_ITEMS,
  ID_TYPES,
  IEC_ITEMS,
  MEDICINE_PREVENTS_OPTIONS,
  MOBILIZATION_ITEMS,
  SARMAAN_ACSM_DESC,
  SARMAAN_ACSM_FORM_NAME,
} from "@/lib/sarmaan/acsmChecklist";
import { buildNameToIdMap, evaluateRelevant } from "@/lib/skipLogic";

import { awareness, AWARENESS_TARGETS, banner, BMZ_BANDS, BMZ_COMPLIANCE, decorate, EYE_WG_MAX, heading, REPEAT_N, SEX_COLUMNS, specialDesign as designOf, specialPalette, stats, sum, table } from "./mobile-special-design";
import { MobileFormDesign, MobileFormTheme, MobileGroup, type MobileGroupShape, type MobileQuestionShape } from "./mobile";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SPECIAL_ID = new RegExp(`^special-([a-z0-9_]+)-(${UUID})$`);

/** A special form is kept once per project, under this id. */
export const specialId = (code: string, projectId: string): string => `special-${code}-${projectId.toLowerCase()}`;
export function parseSpecialId(id: string): { code: string; projectId: string } | null {
  const match = SPECIAL_ID.exec(id.trim().toLowerCase());
  return match?.[1] && match[2] ? { code: match[1], projectId: match[2] } : null;
}

export const irfCode = (category: string): string => `irf_${category}`;
export const SPECIAL_CODES = ["bloomberg", "bmz", "eye_daily", "eye_wg", "seeclear", "sarmaan", "acsm", "sbc", ...IRF_CATEGORY_FORMS.map((form) => irfCode(form.id))];
const irfForm = (code: string): IrfCategoryForm | null => (code.startsWith("irf_") ? (getCategoryForm(code.slice(4)) ?? null) : null);

export const SpecialFormSummary = z.object({
  /** `special-<code>-<project>`: what the phone keeps the form under and sends entries with. */
  id: z.string(),
  code: z.string(),
  projectId: z.uuid(),
  projectName: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  questionCount: z.number(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const SpecialForm = SpecialFormSummary.extend({
  requireLocation: z.boolean(),
  theme: MobileFormTheme.nullable(),
  groups: z.array(MobileGroup),
  /** The web filler's own page. Null on a form with none; absent from phones that kept the form before it was sent. */
  design: MobileFormDesign.nullable().default(null),
});

export interface SchoolRow {
  school_key: string;
  school_name: string;
  school_code: string | null;
  school_type: string | null;
  school_level: string | null;
  ownership: string | null;
  state: string | null;
  lga: string | null;
  ward: string | null;
  location: string | null;
  state_label: string | null;
  lga_label: string | null;
  ward_label: string | null;
  location_label: string | null;
}

/** What a form's choices are filled from when it is downloaded. */
export interface SpecialChoices {
  /** Bloomberg: the schools this account may validate. */
  schools: SchoolRow[];
  /** BMZ: the LGAs of Jigawa. */
  lgas: string[];
  /** Eye Health daily report: the project's facilities. */
  facilities: FacilityRow[];
}
export const NO_CHOICES: SpecialChoices = { schools: [], lgas: [], facilities: [] };

export interface FacilityRow {
  id: string;
  name: string;
  state: string | null;
  lga: string | null;
}

// ---------- question helpers ----------

type Extra = Partial<MobileQuestionShape>;
type Pair = readonly [value: string, label: string];
const q = (id: string, type: string, label: string, extra: Extra = {}): MobileQuestionShape => ({
  id,
  name: id,
  type,
  label,
  hint: null,
  required: false,
  relevant: null,
  options: [],
  cascadeParentId: null,
  min: null,
  max: null,
  step: null,
  unit: null,
  wholeNumber: false,
  calculation: null,
  defaultToday: false,
  ...extra,
});
const MAX_COUNT = 100_000_000;
const count = (id: string, label: string, extra: Extra = {}) => q(id, "number", label, { min: 0, max: MAX_COUNT, wholeNumber: true, ...extra });
const choice = (id: string, label: string, options: readonly Pair[], extra: Extra = {}) =>
  q(id, "select_one", label, { options: options.map(([value, text]) => ({ value, label: text, parentValue: null })), ...extra });
const many = (id: string, label: string, options: readonly Pair[], extra: Extra = {}) => ({ ...choice(id, label, options, extra), type: "select_multiple" });
const same = (labels: readonly string[]): Pair[] => labels.map((label) => [label, label] as const);
const pairs = (items: readonly { value: string; label: string }[]): Pair[] => items.map((item) => [item.value, item.label] as const);
const YES_NO: Pair[] = [
  ["yes", "Yes"],
  ["no", "No"],
];
const group = (id: string, label: string, questions: MobileQuestionShape[], relevant: string | null = null): MobileGroupShape => ({ id, label, relevant, repeat: false, questions });
const is = (id: string, value: string) => `\${${id}} = '${value}'`;
const picked = (id: string, value: string) => `selected(\${${id}}, '${value}')`;

// ---------- Bloomberg ----------

/** Carried at the end of a choice whose name the LEA dataset left out, so the "specify" question shows for it. */
const MISSING = "~missing";
const marked = (value: string, missing: boolean) => (missing ? `${value} ${MISSING}` : value);
const unmarked = (value: unknown): string => String(value ?? "").replace(new RegExp(`\\s+${MISSING}$`), "").trim();
const isMissing = (label: string | null | undefined) => normalizeMissingLabel(label) === MISSING_LOCATION_LABEL;

const EVIDENCE: { slot: string; label: string; required: boolean }[] = [
  { slot: "signboard", label: "School Signboard / Building", required: true },
  { slot: "classroom", label: "Classroom / Students", required: true },
  { slot: "register", label: "Attendance Register", required: true },
  { slot: "additional", label: "Additional Evidence", required: false },
];
const SPECIFY: { key: string; from: string; label: string }[] = [
  { key: "state", from: "school_state", label: "State" },
  { key: "lga", from: "school_lga", label: "LGA" },
  { key: "ward", from: "school_ward", label: "Ward" },
  { key: "location", from: "school_location", label: "Community / Location" },
  { key: "school", from: "school", label: "School Name" },
];

interface Option {
  label: string;
  value: string;
  parentValue: string | null;
}

/** State → LGA → Ward → Community → School, each narrowed by the one above it, from the schools the account may see. */
export function schoolOptions(schools: SchoolRow[]): { state: Option[]; lga: Option[]; ward: Option[]; location: Option[]; school: Option[] } {
  const out = { state: [] as Option[], lga: [] as Option[], ward: [] as Option[], location: [] as Option[], school: [] as Option[] };
  const seen = new Map<string, string>();
  const level = (list: Option[], prefix: string, path: string, label: string | null, raw: string | null, parent: string | null): string => {
    const known = seen.get(`${prefix}:${path}`);
    if (known) return known;
    const shown = normalizeMissingLabel(label) || raw || MISSING_LOCATION_LABEL;
    const value = marked(`${prefix}${list.length + 1}`, shown === MISSING_LOCATION_LABEL);
    seen.set(`${prefix}:${path}`, value);
    list.push({ label: shown, value, parentValue: parent });
    return value;
  };
  for (const school of schools) {
    const statePath = school.state ?? "";
    const lgaPath = `${statePath}|${school.lga ?? ""}`;
    const wardPath = `${lgaPath}|${school.ward ?? ""}`;
    const locationPath = `${wardPath}|${school.location ?? ""}`;
    const state = level(out.state, "s", statePath, school.state_label, school.state, null);
    const lga = level(out.lga, "g", lgaPath, school.lga_label, school.lga, state);
    const ward = level(out.ward, "w", wardPath, school.ward_label, school.ward, lga);
    const location = level(out.location, "c", locationPath, school.location_label, school.location, ward);
    const name = normalizeMissingLabel(school.school_name) || school.school_key;
    out.school.push({ label: school.school_code ? `${name} (${school.school_code})` : name, value: marked(school.school_key, isMissing(school.school_name)), parentValue: location });
  }
  const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label);
  out.state.sort(byLabel);
  out.lga.sort(byLabel);
  out.ward.sort(byLabel);
  out.location.sort(byLabel);
  out.school.sort(byLabel);
  return out;
}

function bloombergGroups(schools: SchoolRow[]): MobileGroupShape[] {
  const options = schoolOptions(schools);
  const specify = (key: string) => {
    const item = SPECIFY.find((entry) => entry.key === key);
    return item ? [q(`specify_${key}`, "text", `Specify ${item.label}`, { required: true, relevant: picked(item.from, MISSING), hint: "The LGA dataset left this out. Type the correct name." })] : [];
  };
  const enrolment = (id: string, label: string, classes: ClassDef[]) =>
    group(
      id,
      label,
      [
        banner(`${id}_note`, "Enter the actual number of pupils/students by class and sex. Do not estimate — use the school register or verified head count.", "#1f6feb", "#eef4ff"),
        ...table(
          `${id}_table`,
          label,
          [...SEX_COLUMNS],
          classes.map((item) => ({ label: item.label, cells: [count(`${item.key}_male`, `${item.label} — Male`, { required: true }), count(`${item.key}_female`, `${item.label} — Female`, { required: true })] })),
          { color: "#1f6feb", tint: "#eef4ff" },
        ),
        ...(id === "sss"
          ? [
              stats("enrolment_totals", "Totals", [
                { label: "Total Male", color: "#2563eb", measure: sum(ALL_CLASSES.map((item) => `${item.key}_male`)) },
                { label: "Total Female", color: "#db2777", measure: sum(ALL_CLASSES.map((item) => `${item.key}_female`)) },
                { label: "Grand Total", color: "#16a34a", measure: sum(ALL_CLASSES.flatMap((item) => [`${item.key}_male`, `${item.key}_female`])) },
              ]),
            ]
          : []),
      ],
    );
  return [
    group("school", "School Information", [
      banner("school_note", "Select the assigned school. LEA baseline enrolment figures are hidden from validators.", "#1f6feb", "#eef4ff"),
      q("school_state", "select_one", "State", { required: true, options: options.state }),
      ...specify("state"),
      q("school_lga", "select_one", "LGA", { required: true, options: options.lga, cascadeParentId: "school_state" }),
      ...specify("lga"),
      q("school_ward", "select_one", "Ward", { required: true, options: options.ward, cascadeParentId: "school_lga" }),
      ...specify("ward"),
      q("school_location", "select_one", "Community / Location", { required: true, options: options.location, cascadeParentId: "school_ward" }),
      ...specify("location"),
      q("school", "select_one", "School Name", { required: true, options: options.school, cascadeParentId: "school_location" }),
      ...specify("school"),
      q("gps", "geopoint", "GPS Location", { required: true, hint: "Capture it at the school." }),
    ]),
    group("verification", "School Verification", [
      choice("school_exists", "Does the school exist at this location?", YES_NO, { required: true }),
      choice("not_found_reason", "Reason school was not found", pairs(NOT_FOUND_REASONS), { required: true, relevant: is("school_exists", "no") }),
      choice("operational_status", "Operational Status", pairs(OPERATIONAL_STATUS), { required: true, relevant: is("school_exists", "yes") }),
      q("head_teacher", "text", "Head Teacher / Contact Person", { required: true, relevant: is("school_exists", "yes") }),
      q("head_phone", "text", "Phone Number", { required: true, relevant: is("school_exists", "yes") }),
      q("date_of_visit", "date", "Date of Visit", { required: true, relevant: is("school_exists", "yes"), defaultToday: true }),
      choice("register_available", "Register Available", YES_NO, { relevant: is("school_exists", "yes") }),
    ]),
    enrolment("primary", "Primary Section (P1 – P6)", PRIMARY_CLASSES),
    enrolment("jss", "Junior Secondary (JSS1 – JSS3)", JSS_CLASSES),
    enrolment("sss", "Senior Secondary (SS1 – SS3)", SSS_CLASSES),
    group("evidence", "Required Photo Evidence", [
      ...EVIDENCE.map((item) => q(`evidence_${item.slot}`, "photo", item.label, { required: item.required })),
      q("remarks", "textarea", "Validator Remarks", { required: true }),
      q("confirmed", "acknowledge", "I confirm these figures were taken from the school register or a verified head count.", { required: true }),
    ]),
  ];
}

// ---------- BMZ ----------

function bmzGroups(lgas: string[]): MobileGroupShape[] {
  const avail = pairs(AVAIL_OPTIONS);
  return [
    group("identification", "A · Identification", [
      choice("cadre", "Cadre", pairs(CADRE_OPTIONS), { required: true }),
      choice("sex", "Sex", pairs(SEX_OPTIONS), { required: true }),
      q("community_ward", "text", "Community / Ward", { required: true }),
      choice("bmz_lga", "LGA", same(lgas), { required: true }),
      q("date_of_visit", "date", "Date of visit", { required: true, defaultToday: true }),
      q("state_supervisor", "text", "State Supervisor", { required: true }),
      q("gps", "geopoint", "GPS Location", { required: true }),
    ]),
    group("training", "B · Training & Capacity", [
      choice("trained_eye_care", "5. Trained on primary eye care?", YES_NO, { required: true }),
      q("last_training_date", "date", "Date of last training", { required: true, relevant: is("trained_eye_care", "yes") }),
      choice("refresher_status", "6. Refresher / on-job training received this quarter?", pairs(REFRESHER_OPTIONS), { required: true }),
    ]),
    group("service", "C · Service Delivery", [
      many(
        "activities",
        "7. Primary activity this quarter (tick all that apply)",
        PRIMARY_ACTIVITIES.map((item) => [item.key, item.label] as const),
        { required: true },
      ),
      q("activity_other", "text", "Other activity (specify)", { required: true, relevant: picked("activities", "other") }),
      q("linked_facility", "text", "8. Linked health facility", { required: true }),
      choice("screening_kits", "9. Screening kits available & in use?", avail, { required: true }),
      choice("eye_poster", "Eye poster available in the facility?", avail, { required: true }),
      choice("register_updated", "10. Register / referral form up to date?", YES_NO, { required: true }),
      q("register_reason", "text", "If No, reason", { required: true, relevant: is("register_updated", "no") }),
      choice("referrals_evidence", "11. Evidence of referrals sent to facility?", YES_NO, { required: true }),
      choice("referrals_made", "Were any referrals made?", [["yes", "Yes"], ["no", "No referrals made"]], { required: true }),
      count("num_referrals", "Number of referrals", { required: true, relevant: is("referrals_made", "yes") }),
      count("total_screened", "Total number screened"),
    ]),
    group("output", "D · Output", [count("gatherings", "12. Number of community gatherings where eye health was disseminated this quarter", { required: true })]),
    group("challenges", "E · Challenges & Support", [
      many(
        "challenges",
        "13. Challenges faced (tick all + explain)",
        CHALLENGE_ITEMS.map((item) => [item.key, item.label] as const),
        { required: true },
      ),
      ...CHALLENGE_ITEMS.map((item) => q(`challenge_${item.key}`, "text", `${item.label} — please explain`, { required: true, relevant: picked("challenges", item.key) })),
      q("suggestion_a", "text", "14. Suggestions to improve support — a"),
      q("suggestion_b", "text", "Suggestion b"),
      q("suggestion_c", "text", "Suggestion c"),
    ]),
    group("comment", "F · Supervisor Comment", [
      {
        ...banner("compliance", "Monitoring compliance index", "#0f6b52", "#0b3d2e"),
        widget: { kind: "meter", title: "Monitoring compliance index", color: "#0f6b52", tint: "#0b3d2e", measure: BMZ_COMPLIANCE, bands: BMZ_BANDS },
      },
      q("comments", "textarea", "15. Comments / Feedback"),
      q("action_points", "textarea", "16. Action points for next monitoring"),
    ]),
    group("signoff", "Sign-off", [
      q("respondent_name", "text", "Name of respondent", { required: true }),
      q("respondent_sig_date", "date", "Respondent signature date", { required: true, defaultToday: true }),
      q("supervisor_name", "text", "Name of supervisor", { required: true }),
      q("supervisor_sig_date", "date", "Supervisor signature date", { required: true, defaultToday: true }),
    ]),
  ];
}

// ---------- SARMAAN ACSM & MDA Supervision Checklist ----------

const YNP = same(["Yes", "No", "Partly", "N/A"]);
const YN = same(["Yes", "No"]);
const YNA = same(["Yes", "No", "N/A"]);

function sarmaanGroups(): MobileGroupShape[] {
  const caregivers = Array.from({ length: AWARENESS_SAMPLE_SIZE }).flatMap((_, index) => [
    heading(`aw_${index + 1}_heading`, `Caregiver ${index + 1}`, "#7C5CFF", "#EFEBFE", "person|person"),
    ...AWARENESS_COLUMNS.map((column) => choice(`aw_${index + 1}_${column.name}`, `Caregiver ${index + 1} — ${column.label}`, column.kind === "select" ? same(column.options ?? []) : YN)),
  ]);
  return [
    group("acsm_location_teams", "A. Location & Teams", [
      // State, LGA and Ward carry no list of their own: the phone fills them from the national registry.
      q(ACSM_FIELD.state, "select_one", "State", { required: true }),
      q(ACSM_FIELD.lga, "select_one", "LGA", { required: true }),
      q(ACSM_FIELD.ward, "select_one", "Ward"),
      q(ACSM_FIELD.community, "text", "Community"),
      q(ACSM_FIELD.wardApexFacility, "text", "Ward Apex Facility"),
      q(ACSM_FIELD.gps, "geopoint", "Supervision Location (GPS)", { required: true, hint: "Pins this visit on the supervision map." }),
      q(ACSM_FIELD.supervisionDate, "date", "Date", { required: true, defaultToday: true }),
      q(ACSM_FIELD.teamSupervised, "text", "Team(s) Supervised"),
      count(ACSM_FIELD.teamsPlanned, "Teams Planned", { required: true, min: 1, appearance: "kpi", tone: "#2F6FE6" }),
      count(ACSM_FIELD.teamsWentOut, "Teams That Went Out", { required: true, appearance: "kpi", tone: "#22A55A" }),
      {
        ...banner("deployment", "Deployment rate", "#2F6FE6", "#EAF1FE"),
        widget: { kind: "bars", items: [{ label: "Deployment Rate", color: "#2F6FE6", measure: { kind: "ratio", ids: [ACSM_FIELD.teamsWentOut], over: [ACSM_FIELD.teamsPlanned] } }] },
      },
      q(ACSM_FIELD.teamReason, "text", "Reason any team did not go out", { hint: "Needed when fewer teams went out than were planned." }),
    ]),
    group(
      "acsm_iec",
      "B. IEC Materials & Visibility",
      IEC_ITEMS.map((item) => choice(item.name, item.label, YNP, { required: true })),
    ),
    group("acsm_mobilization", "C. Town Announcers & Mobilization", [
      ...MOBILIZATION_ITEMS.map((item) => choice(item.name, item.label, YN)),
      many(ACSM_FIELD.idType, "Type of identification", same(ID_TYPES)),
      ...ANNOUNCEMENT_CONTENT_ITEMS.map((item) => choice(item.name, item.label, YN)),
      many(ACSM_FIELD.medicinePrevents, "What caregivers think the medicine prevents", same(MEDICINE_PREVENTS_OPTIONS)),
    ]),
    group("acsm_awareness", "D. Community Awareness Validation", [q("acsm_awareness_note", "note", "Ask a sample of 5 caregivers. The awareness rates are worked out from their answers."),
      ...caregivers,
      {
        ...banner("awareness_summary", "Awareness Summary", "#5B3FD6", "#F7F5FF"),
        widget: {
          kind: "bars",
          title: "Awareness Summary",
          color: "#5B3FD6",
          tint: "#F7F5FF",
          note: `Targets: Awareness ≥${AWARENESS_TARGETS.awareness}% · Age Knowledge ≥${AWARENESS_TARGETS.ageKnowledge}% · Free Medicine ≥${AWARENESS_TARGETS.freeMedicine}%`,
          items: [
            { label: "Awareness Rate", color: "#22A55A", target: AWARENESS_TARGETS.awareness, measure: awareness("heard") },
            { label: "Correct Age Knowledge", color: "#F0A020", target: AWARENESS_TARGETS.ageKnowledge, measure: awareness("knows_age") },
            { label: "Free Medicine Knowledge", color: "#7C5CFF", target: AWARENESS_TARGETS.freeMedicine, measure: awareness("knows_free") },
          ],
        },
      },
    ]),
    group(
      "acsm_drug",
      "E. Drug Management & Administration",
      DRUG_ITEMS.map((item) => choice(item.name, item.label, YNA, { required: true })),
    ),
    group("acsm_safety", "F. Eligibility & Safety", [
      ...ELIGIBILITY_ITEMS.map((item) => choice(item.name, item.label, YNA, { required: true })),
      count(ACSM_FIELD.aesObserved, "Adverse events observed"),
      count(ACSM_FIELD.aesReferred, "Adverse events referred to facility"),
    ]),
    group(
      "acsm_documentation",
      "G. Documentation & House Marking",
      DOCUMENTATION_ITEMS.map((item) => choice(item.name, item.label, YNP, { required: true })),
    ),
    group("acsm_summary", "H. Summary & Corrective Actions", [
      q(ACSM_FIELD.issues, "textarea", "Issues identified"),
      q(ACSM_FIELD.corrective, "textarea", "Corrective actions agreed"),
      q(ACSM_FIELD.responsible, "text", "Responsible person"),
      q(ACSM_FIELD.deadline, "date", "Action deadline", { allowFuture: true }),
      q(ACSM_FIELD.supervisorName, "text", "Supervisor name"),
      q(ACSM_FIELD.supervisorSignature, "signature", "Supervisor signature", { required: true }),
      q(ACSM_FIELD.attestation, "acknowledge", "I confirm these observations are accurate and were made during this supervisory visit.", { required: true }),
    ]),
  ];
}

// ---------- SARMAAN ACSM indicator (SAIRF) category forms ----------

/** Pictures an activity form may carry; each needs its signed consent form and an informed-consent confirmation. */
export const IRF_PHOTO_SLOTS = [1, 2, 3] as const;

function irfField(field: IrfCategoryField): MobileQuestionShape[] {
  const base: Extra = { required: field.required === true, hint: field.what ?? null };
  if (field.type === "number") return [count(field.key, field.label, base)];
  if (field.type === "date") return [q(field.key, "date", field.label, { ...base, defaultToday: true })];
  if (field.type === "acceptance") return [choice(field.key, field.label, same(ACCEPTANCE_LEVELS), base)];
  if (field.type === "boolean") return [choice(field.key, field.label, YES_NO, base)];
  if (field.type === "select") {
    const options = same([...(field.options ?? []), ...(field.allowOther ? [OTHER_OPTION] : [])]);
    const other = field.allowOther ? [q(`${field.key}__other`, "text", `${field.label} — specify`, { required: true, relevant: is(field.key, OTHER_OPTION) })] : [];
    return [choice(field.key, field.label, options, base), ...other];
  }
  return [q(field.key, field.type === "longtext" ? "textarea" : "text", field.label, base)];
}

function irfGroups(form: IrfCategoryForm): MobileGroupShape[] {
  const months = getReportingMonthOptions().map((month) => [month.value, month.label] as const);
  return [
    group("reporting", "Reporting details", [
      choice(
        "reporting_level",
        "Reporting level",
        [
          ["lga", "LGA level"],
          ["state", "State level"],
        ],
        { required: true },
      ),
      choice("reporting_month", "Reporting month", months, { required: true }),
      q("state", "select_one", "State", { required: true }),
      q("lga", "select_one", "LGA", { required: true, relevant: is("reporting_level", "lga") }),
      q("ward", "select_one", "Ward", { relevant: is("reporting_level", "lga") }),
      q("focal_person_phone", "text", "Focal person phone"),
      ...(form.perMinistry
        ? [
            choice("ministry", "Reporting category / ministry", same([...MINISTRY_DEPARTMENTS, OTHER_OPTION]), { required: true, hint: "Each visit is one ministry or department. Add another visit for the next one." }),
            q("ministry_other", "text", "Ministry / department name", { required: true, relevant: is("ministry", OTHER_OPTION) }),
          ]
        : []),
      q("gps", "geopoint", "GPS Location", { required: true }),
    ]),
    ...form.groups.map((item, index) => group(`activity_${index + 1}`, item.activity, item.fields.flatMap(irfField))),
    group("evidence", "Evidence & notes", [
      q("narrative", "textarea", "Narrative / additional notes", { required: true }),
      ...IRF_PHOTO_SLOTS.flatMap((slot) => [
        q(`photo_${slot}`, "photo", slot === 1 ? "Activity picture" : `Activity picture ${slot}`, slot === 1 ? {} : { relevant: `\${photo_${slot - 1}}` }),
        q(`caption_${slot}`, "text", `Caption for picture ${slot}`, { relevant: `\${photo_${slot}}` }),
        q(`consent_${slot}`, "photo", `Signed consent form for picture ${slot}`, { required: true, relevant: `\${photo_${slot}}`, hint: "Take a picture of the signed consent form." }),
        q(`informed_${slot}`, "acknowledge", `INFORMED CONSENT was given for picture ${slot}`, { required: true, relevant: `\${photo_${slot}}` }),
      ]),
    ]),
  ];
}


// ---------- Eye Health Daily Facility Report ----------

const SEXES = [
  ["m", "Male"],
  ["f", "Female"],
] as const;
/** Source documents (register or tally sheet pages) a daily report may carry; the first is required, as on the web. */
export const EYE_DOCUMENT_SLOTS = [1, 2, 3] as const;
const VA_BANDS = [
  ["good", "Good"],
  ["borderline", "Borderline"],
  ["poor", "Poor"],
] as const;
const EYE_TABLE = { color: "#0a628f", tint: "#d6e9f5" };
/** One figure by age band and sex, in the web's own table: a row per age band, Male and Female side by side. */
const byAgeAndSex = (prefix: string, label: string, relevant: string | null = null) =>
  table(
    `${prefix}_table`,
    label,
    [...SEX_COLUMNS],
    AGE_BANDS.map((band) => ({ label: band.label, cells: SEXES.map(([sex, word]) => count(`${prefix}_${band.key}_${sex}`, `${label} — ${band.label}, ${word}`, { max: 5000 })) })),
    { ...EYE_TABLE, relevant },
  );
const bySexRow = (prefix: string, label: string) => ({ label, cells: SEXES.map(([sex, word]) => count(`${prefix}_${sex}`, `${label} — ${word}`, { max: 5000 })) });
const bandsRow = (prefix: string, label: string, short: string) => ({ label: short, cells: VA_BANDS.map(([band, word]) => count(`${prefix}_${band}`, `${label} — ${word}`, { max: 5000 })) });
const VA_COLUMNS = [
  { label: "Good", color: "#16a34a" },
  { label: "Borderline", color: "#f59e0b" },
  { label: "Poor", color: "#dc2626" },
];

/** Which facility and day an eye report or screening is for. A project with no facility list has the name typed. */
function eyeWho(facilities: FacilityRow[]): MobileQuestionShape[] {
  const typed = facilities.length === 0;
  const place = typed || facilities.some((facility) => !facility.state || !facility.lga);
  return [
    typed
      ? q("facility_name", "text", "Reporting facility", { required: true })
      : choice(
          "facility",
          "Reporting facility",
          facilities.map((facility) => [facility.id, facility.lga ? `${facility.name} (${facility.lga})` : facility.name] as const),
          { required: true },
        ),
    ...(place ? [q("state", "select_one", "State", { required: typed, hint: typed ? null : "Only needed when the facility has no State on record." }), q("lga", "select_one", "LGA", { required: typed, hint: typed ? null : "Only needed when the facility has no LGA on record." })] : []),
    q("report_date", "date", "Report date", { required: true, defaultToday: true }),
  ];
}

/** The patients of a daily report that are sections of the form itself, for app versions that cannot add more. */
export const EYE_WG_SLOTS = 10;
export { EYE_WG_MAX, REPEAT_N };
const SCREENED = is("wg_screen", "yes");
const NOT_SCREENED = "${wg_screen} != 'yes'";

/** The patient and the six Washington Group questions, as the web's screening wizard asks them. */
function wgPatientQuestions(prefix: string, example: string): MobileQuestionShape[] {
  return [
    q(`${prefix}label`, "text", "Patient name or initials", { required: true, hint: `For example: Amina B. or ${example}` }),
    choice(`${prefix}sex`, "Sex", SEXES, { required: true }),
    choice(`${prefix}age_band`, "Age band", AGE_BANDS.map((band) => [band.key, band.label] as const), { required: true }),
    q(`${prefix}note`, "note", "Ask each of the six questions as it is written. Read the answers out and choose the one the patient gives."),
    ...WG_DOMAINS.map((domain) => choice(`${prefix}${domain.key}`, domain.question, WG_LEVELS.map((level) => [level.value, level.label] as const), { required: true, hint: domain.label })),
  ];
}

/**
 * Disability screening inside the daily report, as on the web: the patients screened that day are entered with the
 * report and saved as its screenings, and they decide the day's persons with disability.
 */
/** One patient's section; `n` is the patient's number, or the mark the phone replaces with it. */
const wgPatientGroup = (n: string): MobileGroupShape =>
  group(`wg_p${n}`, `Disability screening — Patient ${n}`, wgPatientQuestions(`wg${n}_`, `Patient ${n}`), `${SCREENED} and \${wg_count} >= ${n}`);

function eyeScreeningGroups(): MobileGroupShape[] {
  return [
    group("wg", "Disability screening (WG-SS)", [
      q("wg_intro", "note", "The Washington Group Short Set asks each patient six short questions about seeing, hearing, walking, remembering, self-care and communicating. The answers show who has a disability, so eye care is planned for everyone."),
      choice("wg_screen", "Are you entering patients screened with the WG-SS in this report?", YES_NO, {
        hint: "Choose Yes to enter each patient here. The report then counts persons with disability from their answers.",
      }),
      count("wg_count", "How many patients are you entering?", {
        required: true,
        relevant: SCREENED,
        min: 1,
        max: EYE_WG_MAX,
        hint: `Enter every patient screened today, up to ${EYE_WG_MAX} in one report. You can also add patients one at a time below.`,
      }),
      q("wg_correction_note", "note", "In a correction, enter only patients who were not sent with the earlier report: the earlier screenings are kept.", { relevant: `${SCREENED} and ${is("correction", "correct")}` }),
    ]),
    ...Array.from({ length: EYE_WG_SLOTS }, (_, at) => wgPatientGroup(String(at + 1))),
  ];
}

/** The patient section the phone repeats past the form's own, with the mark where the patient's number goes. */
export const eyeScreeningTemplate = (): MobileGroupShape => wgPatientGroup(REPEAT_N);

/** Answers of the outreach arm carry this in front of the facility arm's own names. */
const OUTREACH = "out_";
const HELD_OUTREACH = is("outreach", "yes");

/**
 * The figures one arm of the day records. The facility arm keeps the names it always had; the outreach arm repeats
 * them, shown only when outreach was held. Persons with disability are asked once, for the whole day, as on the web.
 */
function eyeArmGroups(prefix: "" | typeof OUTREACH): MobileGroupShape[] {
  const outreach = prefix === OUTREACH;
  const shown = outreach ? HELD_OUTREACH : null;
  const title = (label: string) => (outreach ? `Outreach — ${label}` : label);
  const blank = q(`${prefix}eye_blank_note`, "note", outreach ? "Outreach figures only. Leave a box empty where the figure is zero." : "Leave a box empty where the figure is zero.");
  return [
    group(
      `${prefix}consult`,
      title("Persons consulted"),
      [
        blank,
        ...byAgeAndSex(`${prefix}consult`, "Persons consulted"),
      ],
      shown,
    ),
    ...SCREEN_ITEMS.map((item) =>
      group(
        `${prefix}screen_${item.key}`,
        title(`Screening — ${item.label}`),
        [
          ...byAgeAndSex(`${prefix}screen_${item.key}`, item.label),
          ...(item.key === "other" ? [q(`${prefix}screen_other_text`, "text", "Specify the other eye conditions screened", { hint: "Needed when any are recorded." })] : []),
        ],
        shown,
      ),
    ),
    ...SURGERY_ITEMS.map((item) => group(`${prefix}surgery_${item.key}`, title(`Surgery — ${item.label}`), byAgeAndSex(`${prefix}surgery_${item.key}`, item.label), shown)),
    ...LENS_TYPES.map((item) => group(`${prefix}lenses_${item.key}`, title(`Lenses prescribed — ${item.label}`), byAgeAndSex(`${prefix}lenses_${item.key}`, "Lenses prescribed"), shown)),
    ...LENS_TYPES.map((item) => group(`${prefix}glasses_${item.key}`, title(`Glasses dispensed — ${item.label}`), byAgeAndSex(`${prefix}glasses_${item.key}`, "Glasses dispensed"), shown)),
    group(`${prefix}refer_in`, title("Referrals received"), table(`${prefix}referin_table`, "Referrals received", [...SEX_COLUMNS], REFER_IN.map((item) => bySexRow(`${prefix}referin_${item.key}`, item.label)), { color: "#e9590c", tint: "#fde9dc" }), shown),
    group(`${prefix}refer_out`, title("Referrals sent out"), table(`${prefix}referout_table`, "Referrals sent out", [...SEX_COLUMNS], REFER_OUT.map((item) => bySexRow(`${prefix}referout_${item.key}`, item.label)), { color: "#e9590c", tint: "#fde9dc" }), shown),
  ];
}

/** The section that holds the switch between the facility's figures and the outreach's. */
export const EYE_ARMS = "arms";

function eyeDailyGroups(facilities: FacilityRow[]): MobileGroupShape[] {
  const facility = eyeArmGroups("");
  const outreach = eyeArmGroups(OUTREACH);
  const boxes = (pattern: RegExp) => [...facility, ...outreach].filter((item) => pattern.test(item.id)).flatMap((item) => item.questions.filter((question) => question.appearance === "cell").map((question) => question.id));
  return [
    group("who", "Reporting facility", [
      ...eyeWho(facilities),
      q("gps", "geopoint", "Reporting GPS location", { required: true, hint: "Capture it at the facility." }),
      choice(
        "correction",
        "Is this a new report or a correction?",
        [
          ["new", "New report for this day"],
          ["correct", "Correction of a report already sent"],
        ],
        { hint: "A correction replaces the figures already sent for this facility and day. Enter the full, corrected figures. Leave empty for a new report." },
      ),
    ]),
    ...eyeScreeningGroups(),
    // Drawn on the phone as the web's switch between the two sets of figures, on every step that has both.
    group(EYE_ARMS, "Facility and outreach", [
      choice("outreach", "Was community outreach also held today?", YES_NO, { hint: "Choose Yes to record outreach figures separately. The report totals combine facility and outreach." }),
      q("outreach_community", "text", "Community where the outreach was held", { required: true, relevant: HELD_OUTREACH, hint: "For example: Kofar Fada, Dutse Ward" }),
    ]),
    ...facility,
    ...outreach,
    // Asked once for the whole day, whichever set is open, as on the web.
    group("pwd", "Persons with disability", [
      stats("consult_day_total", "Total consulted (facility + outreach)", [{ label: "Total consulted (facility + outreach)", color: "#0a628f", measure: sum(boxes(/^(out_)?consult$/)) }], HELD_OUTREACH),
      q("pwd_from_wg", "note", "Persons with disability are counted from the WG-SS screenings entered in this report.", { relevant: SCREENED }),
      ...byAgeAndSex("pwd", "Persons with disability", NOT_SCREENED),
    ]),
    group(
      "refer_day",
      "Referrals — day total",
      [
        stats("refer_day_total", "Day total (facility + outreach)", [
          { label: "Referrals received (facility + outreach)", color: "#07395a", measure: sum(boxes(/^(out_)?refer_in$/)) },
          { label: "Referrals sent out (facility + outreach)", color: "#e9590c", measure: sum(boxes(/^(out_)?refer_out$/)) },
        ]),
      ],
      HELD_OUTREACH,
    ),
    group("csom", "Cataract Surgery Outcome Monitoring (CSOM)", [
      choice("csom", "Record cataract surgery outcomes with this report?", YES_NO, { required: true }),
      count("csom_surgeries", "Surgeries in this CSOM episode", { required: true, max: 5000, relevant: is("csom", "yes") }),
      count("csom_biometry", "Surgeries done after biometry", { max: 5000, relevant: is("csom", "yes") }),
      count("csom_iol", "Surgeries with IOL", { max: 5000, relevant: is("csom", "yes") }),
      count("csom_discharge_surgeries", "Surgeries assessed at discharge", { max: 5000, relevant: is("csom", "yes"), hint: "Leave empty to use the episode's surgeries." }),
      ...table("csom_discharge_table", "Visual acuity at discharge", VA_COLUMNS, [bandsRow("csom_discharge_presenting", "At discharge, presenting vision", "Presenting vision"), bandsRow("csom_discharge_pinhole", "At discharge, pinhole vision", "Pinhole vision")], { color: "#0f756d", tint: "#d9f1ee", relevant: is("csom", "yes") }),
      count("csom_followup_surgeries", "Surgeries assessed at follow-up (4 weeks or more)", { max: 5000, relevant: is("csom", "yes"), hint: "Leave empty to use the episode's surgeries." }),
      ...table("csom_followup_table", "Visual acuity at follow-up", VA_COLUMNS, [bandsRow("csom_followup_presenting", "At follow-up, presenting vision", "Presenting vision"), bandsRow("csom_followup_bcva", "At follow-up, pinhole / best corrected vision", "Pinhole / best corrected")], { color: "#0f756d", tint: "#d9f1ee", relevant: is("csom", "yes") }),
    ]),
    group("signoff", "Source documents & sign-off", [
      ...EYE_DOCUMENT_SLOTS.flatMap((slot) => [
        q(`doc_${slot}`, "photo", slot === 1 ? "Photo of the source document (register or tally sheet)" : `Source document ${slot}`, slot === 1 ? { required: true } : { relevant: `\${doc_${slot - 1}}` }),
        q(`doc_${slot}_label`, "text", `Label for source document ${slot}`, { required: true, relevant: `\${doc_${slot}}`, hint: "For example: Outpatient register p.4" }),
      ]),
      q("prepared_by", "text", "Prepared by", { required: true }),
      q("confirmed_by", "text", "Confirmed by (facility in-charge)", { required: true }),
      q("notes", "textarea", "Notes (optional)"),
      q("confirm_unusual", "acknowledge", "I have checked any figures that look unusual against the register"),
    ]),
  ];
}

// ---------- Patient Disability Screening (WG-SS) ----------

export const EYE_WG_NAME = "Patient Disability Screening (WG-SS)";

/** One patient's Washington Group Short Set screening for a facility day, as the web's screening wizard asks it. */
function eyeWgGroups(facilities: FacilityRow[]): MobileGroupShape[] {
  return [
    group("who", "Facility and day", eyeWho(facilities)),
    group("patient", "Patient", [
      q("patient_label", "text", "Patient name or initials", { required: true, hint: "For example: Amina B. or Patient 3" }),
      choice("sex", "Sex", SEXES, { required: true }),
      choice("age_band", "Age band", AGE_BANDS.map((band) => [band.key, band.label] as const), { required: true }),
    ]),
    group(
      "wg",
      "Washington Group questions",
      [
        q("wg_note", "note", "Six short questions identify functional difficulties so eye care is planned inclusively. Ask each one as it is written."),
        ...WG_DOMAINS.map((domain) => choice(`wg_${domain.key}`, domain.question, WG_LEVELS.map((level) => [level.value, level.label] as const), { required: true, hint: domain.label })),
      ],
    ),
  ];
}

// ---------- ACSM and SBC Indicator Reporting ----------

/** The last twelve months, newest first: a report is for one of them. */
function reportingPeriods(): Pair[] {
  const now = new Date();
  return Array.from({ length: 12 }, (_, back) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const label = `${MONTHS[month.getUTCMonth()]} ${month.getUTCFullYear()}`;
    return [label, label] as const;
  });
}

const reportingGroup = (sources: readonly string[]): MobileGroupShape =>
  group("reporting", "Reporting details", [
    choice("reporting_period", "Reporting period", reportingPeriods(), { required: true }),
    choice("reporting_level", "Reporting level", pairs(REPORTING_LEVELS), { required: true }),
    q("date_reported", "date", "Date reported", { required: true, defaultToday: true }),
    q("state", "select_one", "State", { required: true }),
    q("lga", "select_one", "LGA"),
    q("ward", "select_one", "Ward"),
    q("community", "text", "Community"),
    q("officer", "text", "Responsible officer", { required: true }),
    choice("data_source", "Data source", same(sources), { required: true }),
  ]);

const resultsGroup = (): MobileGroupShape =>
  group("results", "Target and achievement", [
    q("target", "number", "Target", { required: true, min: 0, hint: "In the indicator's own unit. Must be above zero." }),
    q("actual", "number", "Achieved", { required: true, min: 0 }),
  ]);

const narrativeGroup = (): MobileGroupShape =>
  group("narrative", "Narrative", [
    q("narrative", "textarea", "Progress narrative"),
    q("story", "textarea", "Contribution story"),
    q("challenges", "textarea", "Key challenges"),
    q("actions", "textarea", "Actions and next steps"),
    q("gps", "geopoint", "GPS Location", { required: true }),
  ]);

const indicatorGroup = (categories: readonly { value: string; label: string }[], indicators: Record<string, readonly { value: string; label: string }[]>, levels: readonly { value: string; label: string }[], extra: MobileQuestionShape[]): MobileGroupShape =>
  group("indicator", "Indicator", [
    choice("category", "Thematic area", pairs(categories), { required: true }),
    q("indicator", "select_one", "Indicator", {
      required: true,
      cascadeParentId: "category",
      options: categories.flatMap((category) => (indicators[category.value] ?? []).map((item) => ({ value: item.value, label: item.label, parentValue: category.value }))),
    }),
    choice("indicator_level", "Indicator level", pairs(levels), { hint: "Leave empty to use the indicator's usual level." }),
    ...extra,
  ]);

/** The answer that holds one bucket of one disaggregation. */
const bucketId = (dimension: string, bucket: string): string => `dis_${dimension}_${bucket}`;

function acsmGroups(): MobileGroupShape[] {
  // A breakdown is asked only for the indicators that carry it, as on the web.
  const carries = (dimension: string) => ACSM_ALL.filter((item) => item.disaggregations.includes(dimension)).map((item) => is("indicator", item.value)).join(" or ");
  const dimensions = Object.values(DISAGG_DIMENSIONS).filter((dimension) => carries(dimension.key));
  return [
    indicatorGroup(ACSM_CATEGORIES, ACSM_INDICATORS, ACSM_LEVELS, [q("target_group", "text", "Target group")]),
    reportingGroup(ACSM_SOURCES),
    resultsGroup(),
    group(
      "breakdown",
      "Disaggregation",
      dimensions.flatMap((dimension) => dimension.buckets.map((bucket) => count(bucketId(dimension.key, bucket.key), `${dimension.label} — ${bucket.label}`, { relevant: carries(dimension.key), hint: dimension.hint ?? null }))),
      dimensions.map((dimension) => carries(dimension.key)).join(" or "),
    ),
    narrativeGroup(),
  ];
}

function sbcGroups(): MobileGroupShape[] {
  return [
    indicatorGroup(SBC_CATEGORIES, SBC_INDICATORS, SBC_LEVELS, []),
    reportingGroup(SBC_SOURCES),
    resultsGroup(),
    group("engagement", "Engagement", [
      choice("stakeholder", "Stakeholder type", same(STAKEHOLDER_TYPES), { required: true }),
      choice("engagement", "Type of engagement", same(ENGAGEMENT_TYPES), { required: true }),
      choice("channel", "Communication channel", same(COMMUNICATION_CHANNELS), { required: true }),
      choice("reach_type", "Reach type", pairs(REACH_TYPES), { required: true }),
    ]),
    group("breakdown", "Disaggregation", [
      count("female", "Reached — Female"),
      count("male", "Reached — Male"),
      count("age_under18", "Age — Under 18"),
      count("age_18_35", "Age — 18 to 35"),
      count("age_35_plus", "Age — 35 and above"),
    ]),
    narrativeGroup(),
  ];
}

// ---------- See Clear: Eye Health Facility Monitoring Checklist ----------

/** Monitoring team members a visit may name besides the officer. */
export const SEECLEAR_TEAM_SLOTS = [1, 2, 3] as const;
const EQUIP_STATUSES = (Object.keys(EQUIP_STATUS_META) as EquipStatus[]).map((status) => [status, EQUIP_STATUS_META[status].label] as const);
const yesNoBlock = (prefix: string, questions: YesNoQ[]) => questions.map((item) => choice(`${prefix}${item.key}`, item.label, YES_NO, { required: true }));

function seeclearGroups(): MobileGroupShape[] {
  return [
    group("profile", "Visit Details", [
      q("date_of_visit", "date", "Date of Visit", { required: true, defaultToday: true }),
      q("state", "select_one", "State", { required: true }),
      q("lga", "select_one", "LGA", { required: true }),
      q("ward", "select_one", "Ward", { required: true }),
      q("community", "text", "Community / Location", { required: true }),
    ]),
    group("facility", "Facility Information", [
      q("facility_name", "text", "Facility Name", { required: true }),
      choice("facility_level", "Facility Level", pairs(FACILITY_LEVELS), { required: true }),
      choice("ownership", "Ownership", pairs(OWNERSHIP_TYPES), { required: true }),
      choice("functional_status", "Facility Functional Status", pairs(FUNCTIONAL_STATUS), { required: true }),
    ]),
    group("focal", "Focal Person / PIEC", [
      q("focal_name", "text", "Facility focal person — Name", { required: true }),
      q("focal_designation", "text", "Facility focal person — Designation", { required: true, hint: "e.g. Community Health Officer" }),
      q("focal_phone", "text", "Facility focal person — Phone Number", { required: true }),
    ]),
    group("team", "Monitoring Team Members", [
      ...SEECLEAR_TEAM_SLOTS.flatMap((slot) => [
        q(`team_${slot}_name`, "text", `Monitoring team member ${slot} — Name`, slot === 1 ? {} : { relevant: `\${team_${slot - 1}_name}` }),
        q(`team_${slot}_role`, "text", `Monitoring team member ${slot} — Role`, { relevant: `\${team_${slot}_name}` }),
      ]),
      q("gps", "geopoint", "GPS Location", { required: true, hint: "Capture it at the facility." }),
    ]),
    group("general", "1. General Facility Assessment", [...yesNoBlock("gen_", GENERAL_QUESTIONS), count("staff_on_duty", "Staff on duty", { required: true })]),
    group("hr", "2. Human Resources", yesNoBlock("", HR_QUESTIONS)),
    group("infra", "3. Infrastructure & Utilities", yesNoBlock("", INFRA_QUESTIONS)),
    group(
      "equipment",
      "4. Equipment & Medical Supplies",
      EQUIPMENT_ITEMS.map((item) => choice(`eq_${item.key}`, item.label, EQUIP_STATUSES, { required: true })),
    ),
    group("review", "Photo Evidence", SEECLEAR_EVIDENCE.map((item) => q(`evidence_${item.slot}`, "photo", item.label, { required: item.required }))),
    group("findings", "Challenges & Recommendations", [
      many("challenge_list", "Key challenges", same(SEECLEAR_CHALLENGES), { required: true }),
      many("recommendation_list", "Recommendations", same(RECOMMENDATION_OPTIONS), { required: true }),
      q("remarks", "textarea", "Remarks", { required: true }),
    ]),
    group("signoff", "Sign-off", [
      q("officer_signature", "text", "Monitoring Officer Signature (name)", { required: true }),
      q("incharge_signature", "text", "Facility In-Charge Signature (name)", { required: true }),
    ]),
  ];
}

// ---------- registry ----------

interface Meta {
  name: string;
  description: string;
  /** Raised whenever the questions change, so phones holding the form are offered the update. */
  version: string;
  /** Brand colours of the web filler: header band, then accent. */
  colors: [header: string, primary: string];
  requireLocation: boolean;
  /** The private store its pictures are kept in, as on the web. */
  bucket: "bloomberg-evidence" | "irf-evidence" | "beneficiary-media" | "seeclear-evidence" | null;
}

/** When these definitions last changed: phones holding an older copy are offered the form as updated. */
const FORMS_VERSION = "2027-01-05T00:00:00.000Z";

export function specialMeta(code: string): Meta | null {
  if (code === "bloomberg") return { name: BLOOMBERG_FORM_NAME, description: BLOOMBERG_FORM_DESC, version: FORMS_VERSION, colors: ["#0c2340", "#1f6feb"], requireLocation: false, bucket: "bloomberg-evidence" };
  if (code === "bmz") return { name: BMZ_FORM_NAME, description: BMZ_FORM_DESC, version: FORMS_VERSION, colors: ["#0b3d2e", "#0f6b52"], requireLocation: false, bucket: null };
  if (code === "eye_daily") return { name: EYE_REPORT_NAME, description: "State Ministry of Health primary eye care: one report per facility per day, with cataract surgery outcomes.", version: FORMS_VERSION, colors: ["#0c4a6e", "#0284c7"], requireLocation: false, bucket: "beneficiary-media" };
  if (code === "eye_wg") return { name: EYE_WG_NAME, description: "Washington Group Short Set: six questions per patient, one entry per patient screened.", version: FORMS_VERSION, colors: ["#3b1d6e", "#7c3aed"], requireLocation: false, bucket: null };
  if (code === "acsm" || code === "sbc") {
    // The reporting periods move on every month, so the form is offered again as updated then.
    const month = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`;
    const version = month > FORMS_VERSION ? month : FORMS_VERSION;
    return code === "acsm"
      ? { name: ACSM_FORM_NAME, description: ACSM_FORM_DESC, version, colors: ["#062330", "#0e7490"], requireLocation: false, bucket: null }
      : { name: SBC_FORM_NAME, description: SBC_FORM_DESC, version, colors: ["#3b0a45", "#a21caf"], requireLocation: false, bucket: null };
  }
  if (code === "seeclear") return { name: SEECLEAR_FORM_NAME, description: SEECLEAR_FORM_DESC, version: FORMS_VERSION, colors: ["#0b3b6f", "#0d9488"], requireLocation: false, bucket: "seeclear-evidence" };
  if (code === "sarmaan") return { name: SARMAAN_ACSM_FORM_NAME, description: SARMAAN_ACSM_DESC, version: FORMS_VERSION, colors: ["#12325b", "#2f6fe6"], requireLocation: true, bucket: null };
  const form = irfForm(code);
  if (!form) return null;
  // The reporting months move on every month, so the form is offered again as updated then.
  const month = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`;
  const version = FORMS_VERSION;
  return { name: form.name, description: form.description, version: month > version ? month : version, colors: ["#12325b", form.color], requireLocation: false, bucket: "irf-evidence" };
}

function plainGroups(code: string, choices: SpecialChoices): MobileGroupShape[] {
  if (code === "bloomberg") return bloombergGroups(choices.schools);
  if (code === "bmz") return bmzGroups(choices.lgas);
  if (code === "eye_daily") return eyeDailyGroups(choices.facilities);
  if (code === "eye_wg") return eyeWgGroups(choices.facilities);
  if (code === "acsm") return acsmGroups();
  if (code === "sbc") return sbcGroups();
  if (code === "seeclear") return seeclearGroups();
  if (code === "sarmaan") return sarmaanGroups();
  const form = irfForm(code);
  return form ? irfGroups(form) : [];
}

/** A form's sections and questions, drawn as its web filler draws them. */
export function specialGroups(code: string, choices: SpecialChoices = NO_CHOICES): MobileGroupShape[] {
  return decorate(code, plainGroups(code, choices));
}

/** The web filler's page for a form: header band, steps and buttons. */
export function specialDesign(code: string, groups: MobileGroupShape[]): z.input<typeof MobileFormDesign> | null {
  return designOf(code, groups);
}

export function countSpecialQuestions(code: string): number {
  return specialGroups(code).reduce((sum, item) => sum + item.questions.filter((question) => question.type !== "note").length, 0);
}

export function specialTheme(code: string): z.input<typeof MobileFormTheme> | null {
  const meta = specialMeta(code);
  if (!meta) return null;
  const defaults = normalizeFormTheme(null);
  const [headerBg, primary] = meta.colors;
  // The web fillers each have one look, whatever the device is set to: the phone draws that look in light and dark.
  const palette = specialPalette(code);
  if (palette) return { density: "comfortable", radius: 16, light: palette, dark: palette };
  return {
    density: "comfortable",
    radius: 14,
    light: { ...defaults.light, primary, accent: primary, headerBg, headerText: "#ffffff" },
    dark: { ...defaults.dark, primary, accent: primary, headerBg, headerText: "#ffffff" },
  };
}

// ---------- reading the answers ----------

/** Something in the answers that stops the entry being saved; shown to the collector as it is. */
export class SpecialProblem extends Error {}

type Answers = Record<string, unknown>;
const empty = (value: unknown): boolean => value === undefined || value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);
const textOf = (answers: Answers, key: string, max = 2000): string | null => {
  const value = answers[key];
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  if (trimmed.length > max) throw new SpecialProblem(`"${key}" is too long.`);
  return trimmed || null;
};
const countOf = (answers: Answers, key: string): number | null => {
  const value = answers[key];
  if (empty(value)) return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isInteger(n) || n < 0 || n > MAX_COUNT) throw new SpecialProblem(`"${key}" must be a whole number of 0 or more.`);
  return n;
};
const dayOf = (answers: Answers, key: string): string | null => {
  const value = textOf(answers, key, 40);
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}/.test(value) || Number.isNaN(new Date(value.slice(0, 10)).getTime())) throw new SpecialProblem(`"${key}" is not a date.`);
  return value.slice(0, 10);
};
const listOf = (answers: Answers, key: string): string[] => {
  const value = answers[key];
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  return typeof value === "string" && value.trim() ? [value.trim()] : [];
};
const yes = (answers: Answers, key: string): boolean | null => (answers[key] === "yes" ? true : answers[key] === "no" ? false : null);
interface Point {
  lat: number;
  lng: number;
  accuracy: number | null;
}
const pointOf = (answers: Answers, key: string): Point | null => {
  const value = answers[key];
  if (!value || typeof value !== "object") return null;
  const { lat, lng, accuracy } = value as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, accuracy: typeof accuracy === "number" && accuracy >= 0 ? accuracy : null };
};

/** Whose entry it is: the pictures it names must be the ones stored for this very entry. */
export interface EntryOwner {
  userId: string;
  entryId: string;
  projectId: string;
}

/**
 * Where a form's pictures are kept, as on the web: under the caller's own folder for Bloomberg and SAIRF, and
 * under the project's eye reports for a daily report's source documents. The storage rules require exactly these.
 */
export function specialPhotoPrefix(code: string, owner: EntryOwner): string {
  if (code === "eye_daily") return `${owner.projectId}/eye-reports/${owner.entryId}/`.toLowerCase();
  const category = code.startsWith("irf_") ? code.slice(4) : null;
  return (category ? `${owner.userId}/${category}/${owner.entryId}-` : `${owner.userId}/${owner.entryId}/`).toLowerCase();
}
export const specialPhotoPath = (code: string, owner: EntryOwner, photoId: string): string => `${specialPhotoPrefix(code, owner)}${photoId.toLowerCase()}.jpg`;
const PHOTO_NAME = new RegExp(`^${UUID}\\.jpg$`);
const ownPhoto = (path: unknown, code: string, owner: EntryOwner): path is string => {
  if (typeof path !== "string") return false;
  const prefix = specialPhotoPrefix(code, owner);
  return path.startsWith(prefix) && PHOTO_NAME.test(path.slice(prefix.length));
};

const SIGNATURE = /^data:image\/(?:png|jpeg|svg\+xml)[;,]/;
const MAX_SIGNATURE = 200_000;

/**
 * What stops these answers being saved, by the form's own rules: a required question that shows and has no answer,
 * a picture that is not this entry's, a signature that is not one. Null when the entry is complete.
 */
export function specialProblem(code: string, answers: Answers, owner: EntryOwner, choices: SpecialChoices = NO_CHOICES): string | null {
  // The choices matter only where they change which questions are asked (a project with no facility list).
  const groups = specialGroups(code, choices);
  const map = buildNameToIdMap(groups.flatMap((item) => item.questions.map((question) => ({ id: question.id, name: question.name ?? undefined }))));
  // A picture is checked wherever it is named, shown or not: what is saved reads every picture slot.
  for (const question of groups.flatMap((item) => item.questions)) {
    if (question.type === "photo" && !empty(answers[question.id]) && !ownPhoto(answers[question.id], code, owner)) return `The picture for "${question.label}" was not received. Send the entry again.`;
  }
  for (const item of groups) {
    if (!evaluateRelevant(item.relevant ?? undefined, answers, map)) continue;
    for (const question of item.questions) {
      if (question.type === "note" || !evaluateRelevant(question.relevant ?? undefined, answers, map)) continue;
      const value = answers[question.id];
      const missing = empty(value) || (question.type === "acknowledge" && value !== true);
      if (missing) {
        // GPS is asked for by the phone itself, on every form. The server does not refuse an entry over it here, so
        // one finalized on an older app version, before GPS became mandatory, is still accepted; a form whose row
        // cannot be saved without its position refuses that in its own row builder.
        if (question.required && question.type !== "geopoint") return `Complete: ${question.label}.`;
        continue;
      }
      if (question.type === "photo" && !ownPhoto(value, code, owner)) return `The picture for "${question.label}" was not received. Send the entry again.`;
      if (question.type === "signature" && (typeof value !== "string" || !SIGNATURE.test(value) || value.length > MAX_SIGNATURE)) return `Sign again: ${question.label}.`;
    }
  }
  return null;
}

export interface BuildContext extends EntryOwner {
  completedAt: string;
}

// ---------- Bloomberg row ----------

export const bloombergSchoolKey = (answers: Answers): string => unmarked(answers["school"]);

export function toBloombergRow(answers: Answers, school: SchoolRow, context: BuildContext) {
  const gps = pointOf(answers, "gps");
  if (!gps) throw new SpecialProblem("Capture the GPS location at the school.");
  const exists = answers["school_exists"] === "yes" ? "yes" : "no";
  const enrolment: Record<string, { male: number; female: number }> = {};
  let male = 0;
  let female = 0;
  for (const item of ALL_CLASSES) {
    const m = countOf(answers, `${item.key}_male`);
    const f = countOf(answers, `${item.key}_female`);
    if (m === null || f === null) throw new SpecialProblem("Enter male and female counts for every class.");
    enrolment[item.key] = { male: m, female: f };
    male += m;
    female += f;
  }
  const specified: Record<string, string> = {};
  for (const item of SPECIFY) {
    const value = textOf(answers, `specify_${item.key}`, 200);
    if (value) specified[item.key] = value;
  }
  const evidence: Record<string, string> = {};
  for (const item of EVIDENCE) {
    const path = answers[`evidence_${item.slot}`];
    if (typeof path === "string" && path) evidence[item.slot] = path;
  }
  return {
    id: context.entryId,
    validator_id: context.userId,
    school_key: school.school_key,
    state: school.state,
    lga: school.lga,
    ward: school.ward,
    location: school.location,
    school_name: school.school_name,
    school_code: school.school_code,
    school_type: school.school_type,
    school_level: school.school_level,
    ownership: school.ownership,
    gps_lat: gps.lat,
    gps_lng: gps.lng,
    gps_accuracy: gps.accuracy,
    verification: {
      school_exists: exists,
      not_found_reason: exists === "no" ? (textOf(answers, "not_found_reason", 60) ?? "") : "",
      operational_status: exists === "yes" ? (textOf(answers, "operational_status", 60) ?? "operational") : "operational",
      head_teacher: textOf(answers, "head_teacher", 200) ?? "",
      head_phone: textOf(answers, "head_phone", 40) ?? "",
      date_of_visit: dayOf(answers, "date_of_visit") ?? context.completedAt.slice(0, 10),
      register_available: answers["register_available"] !== "no",
    },
    enrolment,
    specified_locations: specified,
    total_male: male,
    total_female: female,
    grand_total: male + female,
    evidence,
    remarks: textOf(answers, "remarks", 5000),
    status: "sent",
    submitted_at: context.completedAt,
    submission_uuid: context.entryId,
    client_submitted_at: context.completedAt,
  };
}

// ---------- BMZ row ----------

export function toBmzRow(answers: Answers, context: BuildContext) {
  const trained = yes(answers, "trained_eye_care");
  const registerUpdated = yes(answers, "register_updated");
  const referralsEvidence = yes(answers, "referrals_evidence");
  const activities = listOf(answers, "activities");
  const refresher = textOf(answers, "refresher_status", 40) ?? "";
  const kits = textOf(answers, "screening_kits", 40) ?? "";
  const poster = textOf(answers, "eye_poster", 40) ?? "";
  const noReferrals = answers["referrals_made"] === "no";
  const compliance = computeCompliance({ trainedEyeCare: trained, refresherStatus: refresher, activitiesCount: activities.length, screeningKits: kits, eyePoster: poster, registerUpdated, referralsEvidence });
  const gps = pointOf(answers, "gps");
  return {
    id: context.entryId,
    monitor_id: context.userId,
    date_of_visit: dayOf(answers, "date_of_visit"),
    state: "Jigawa",
    lga: textOf(answers, "bmz_lga", 120),
    community_ward: textOf(answers, "community_ward", 200),
    state_supervisor: textOf(answers, "state_supervisor", 200),
    cadre: textOf(answers, "cadre", 40),
    sex: textOf(answers, "sex", 20),
    trained_eye_care: trained,
    last_training_date: trained ? dayOf(answers, "last_training_date") : null,
    refresher_status: refresher,
    primary_activities: activities,
    primary_activity_other: activities.includes("other") ? textOf(answers, "activity_other", 500) : null,
    linked_facility: textOf(answers, "linked_facility", 200),
    screening_kits: kits || null,
    eye_poster: poster || null,
    register_updated: registerUpdated,
    register_reason: registerUpdated ? null : textOf(answers, "register_reason", 500),
    referrals_evidence: referralsEvidence,
    num_referrals: noReferrals ? 0 : countOf(answers, "num_referrals"),
    no_referrals: noReferrals,
    total_screened: countOf(answers, "total_screened"),
    gatherings_count: countOf(answers, "gatherings"),
    challenges: listOf(answers, "challenges").map((type) => ({ type, explain: textOf(answers, `challenge_${type}`, 1000) ?? "" })),
    suggestions: ["suggestion_a", "suggestion_b", "suggestion_c"].map((key) => textOf(answers, key, 1000)).filter((value): value is string => !!value),
    supervisor_comments: textOf(answers, "comments", 5000) ?? "",
    action_points: textOf(answers, "action_points", 5000) ?? "",
    respondent_name: textOf(answers, "respondent_name", 200),
    respondent_sig_date: dayOf(answers, "respondent_sig_date"),
    supervisor_name: textOf(answers, "supervisor_name", 200),
    supervisor_sig_date: dayOf(answers, "supervisor_sig_date"),
    gps_lat: gps?.lat ?? null,
    gps_lng: gps?.lng ?? null,
    gps_accuracy: gps?.accuracy ?? null,
    compliance_score: compliance,
    readiness_band: readinessBand(compliance).label,
    status: "sent",
    submission_uuid: context.entryId,
    client_submitted_at: context.completedAt,
  };
}


// ---------- Eye Health daily report row ----------

/** Today in Nigeria: a report cannot be dated after it. */
const lagosToday = (): string => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

/**
 * One facility's day, as the web saves it. The web's own rules decide (`validateReport`): an error stops the
 * report, and a figure that only looks unusual needs the collector's confirmation, as the web asks for.
 */
export function toEyeDailyRow(answers: Answers, facility: FacilityRow | null, context: BuildContext) {
  const name = facility?.name ?? textOf(answers, "facility_name", 200) ?? "";
  const state = facility?.state || textOf(answers, "state", 120) || "";
  const lga = facility?.lga || textOf(answers, "lga", 120) || "";
  const mf = (prefix: string) => ({ m: countOf(answers, `${prefix}_m`) ?? 0, f: countOf(answers, `${prefix}_f`) ?? 0 });
  const ages = (prefix: string) => Object.fromEntries(AGE_BANDS.map((band) => [band.key, mf(`${prefix}_${band.key}`)]));
  const arm = (prefix: "" | typeof OUTREACH) =>
    normSummary({
      consult: ages(`${prefix}consult`),
      pwdAge: ages("pwd"),
      ages: {
        ...Object.fromEntries(SCREEN_ITEMS.map((item) => [`screen.${item.key}`, ages(`${prefix}screen_${item.key}`)])),
        ...Object.fromEntries(SURGERY_ITEMS.map((item) => [`surgery.${item.key}`, ages(`${prefix}surgery_${item.key}`)])),
        ...Object.fromEntries(LENS_TYPES.flatMap((item) => [[`lenses.${item.key}`, ages(`${prefix}lenses_${item.key}`)], [`glasses.${item.key}`, ages(`${prefix}glasses_${item.key}`)]])),
      },
      screenOther: textOf(answers, `${prefix}screen_other_text`, 300) ?? "",
      referIn: Object.fromEntries(REFER_IN.map((item) => [item.key, mf(`${prefix}referin_${item.key}`)])),
      referOut: Object.fromEntries(REFER_OUT.map((item) => [item.key, mf(`${prefix}referout_${item.key}`)])),
    });
  // Patients screened in this report decide the day's persons with disability, as on the web.
  const screened = eyeScreenings(answers);
  const screens = screened.map((item) => ({ sex: item.sex, age_band: item.age_band, has_disability: item.record.hasDisability }));
  const routine = screened.length ? normSummary({ ...arm(""), pwdAge: wgPwdByAge(screens) }) : arm("");
  // With outreach held the same day, the report keeps both arms and totals them, as the web does.
  const summary = answers["outreach"] === "yes" ? combineArms(routine, arm(OUTREACH), { ...routine, outreachCommunity: textOf(answers, "outreach_community", 200) ?? "" }) : routine;
  const band = (prefix: string) => Object.fromEntries(VA_BANDS.map(([key]) => [key, countOf(answers, `${prefix}_${key}`) ?? 0]));
  const csom =
    answers["csom"] === "yes"
      ? normCsom({
          surgeries: countOf(answers, "csom_surgeries") ?? 0,
          biometry: countOf(answers, "csom_biometry") ?? 0,
          iol: countOf(answers, "csom_iol") ?? 0,
          dischargeSurgeries: countOf(answers, "csom_discharge_surgeries"),
          followupSurgeries: countOf(answers, "csom_followup_surgeries"),
          discharge: { presenting: band("csom_discharge_presenting"), pinhole: band("csom_discharge_pinhole") },
          followup: { presenting: band("csom_followup_presenting"), bcva: band("csom_followup_bcva") },
        })
      : null;
  const attachments: EyeAttachment[] = EYE_DOCUMENT_SLOTS.flatMap((slot) => {
    const ref = answers[`doc_${slot}`];
    if (typeof ref !== "string" || !ref) return [];
    return [{ ref, name: `source document ${slot}.jpg`, label: textOf(answers, `doc_${slot}_label`, 200) ?? "", mime: "image/jpeg", size: 0, kind: "image" as const, captured_at: context.completedAt }];
  });
  const gps = pointOf(answers, "gps");
  if (!gps) throw new SpecialProblem("Capture the reporting GPS location before saving this report.");
  const date = dayOf(answers, "report_date") ?? "";
  const preparedBy = textOf(answers, "prepared_by", 200) ?? "";
  const confirmedBy = textOf(answers, "confirmed_by", 200) ?? "";
  const issues = validateReport({ facility: name, date, summary, csom, today: lagosToday(), state, lga, preparedBy, confirmedBy, attachments });
  // More patients screened in an age group than were consulted is a mistake, as on the web. Fewer is expected here:
  // a report on the phone carries only some of the day's screenings, so it is not asked to be confirmed.
  const error = [...issues, ...wgAgeIssues(screens, summary)].find((issue) => issue.level === "error");
  if (error) throw new SpecialProblem(error.message);
  const warning = issues.find((issue) => issue.level === "warning");
  if (warning && answers["confirm_unusual"] !== true) throw new SpecialProblem(`${warning.message} If the figure is right, tick the confirmation at the end of the form and send it again.`);
  return {
    id: context.entryId,
    project_id: context.projectId,
    facility_id: facility?.id ?? null,
    facility_name: name.trim(),
    state: state || null,
    lga: lga || null,
    report_date: date,
    summary,
    csom,
    notes: textOf(answers, "notes", 2000),
    prepared_by: preparedBy,
    confirmed_by: confirmedBy,
    created_by: context.userId,
    attachments,
    gps: { lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy ?? 9999, captured_at: context.completedAt },
  };
}

interface EyeScreening {
  label: string;
  sex: "m" | "f";
  age_band: string;
  record: ReturnType<typeof buildWgRecord>;
}

function wgAnswersOf(answers: Answers, prefix: string): WgAnswers {
  const levels = new Set<string>(WG_LEVELS.map((level) => level.value));
  const wg: WgAnswers = {};
  for (const domain of WG_DOMAINS) {
    const level = answers[`${prefix}${domain.key}`];
    if (typeof level === "string" && levels.has(level)) wg[domain.key] = level as WgLevel;
  }
  return wg;
}

/** The patients screened inside a daily report, each classified by the web's own rule. */
export function eyeScreenings(answers: Answers): EyeScreening[] {
  if (answers["wg_screen"] !== "yes") return [];
  const asked = Number(answers["wg_count"]);
  if (!Number.isInteger(asked) || asked < 1) throw new SpecialProblem("Enter how many patients you are entering for the disability screening.");
  if (asked > EYE_WG_MAX) throw new SpecialProblem(`One report carries up to ${EYE_WG_MAX} screened patients. Send the others in a correction of this report.`);
  // An app version from before patients could be added without limit shows only the form's own sections.
  const sent = (at: number) => Object.keys(answers).some((key) => key.startsWith(`wg${at}_`) && !empty(answers[key]));
  if (asked > EYE_WG_SLOTS && !sent(EYE_WG_SLOTS + 1)) throw new SpecialProblem(`This version of the app enters ${EYE_WG_SLOTS} patients in one report. Update the app to enter all ${asked}, or enter ${EYE_WG_SLOTS} here and send the others in a correction.`);
  return Array.from({ length: asked }, (_, at) => {
    const prefix = `wg${at + 1}_`;
    const who = `disability screening patient ${at + 1}`;
    const label = textOf(answers, `${prefix}label`, 80);
    if (!label) throw new SpecialProblem(`Enter the name or initials of ${who}.`);
    const sex = answers[`${prefix}sex`];
    if (sex !== "m" && sex !== "f") throw new SpecialProblem(`Choose the sex of ${who}.`);
    const band = AGE_BANDS.find((item) => item.key === answers[`${prefix}age_band`]);
    if (!band) throw new SpecialProblem(`Choose the age band of ${who}.`);
    const wg = wgAnswersOf(answers, prefix);
    if (!wgComplete(wg)) throw new SpecialProblem(`Answer all six Washington Group questions for ${who}.`);
    return { label, sex, age_band: band.key, record: buildWgRecord(wg) };
  });
}

/** A report's summary with its persons with disability counted from every screening held for it. */
export function withScreenedDisability<T extends { pwdAge: unknown; pwd: unknown }>(summary: T, screens: { sex: string | null; age_band: string | null; has_disability: boolean }[]): T {
  const pwdAge = wgPwdByAge(screens);
  return { ...summary, pwdAge, pwd: sumMF(pwdAge.a0_14, pwdAge.a15_39, pwdAge.a40) };
}

/** A screening's own id, made from its report's: sending the report again never saves a patient twice. */
const screeningId = (entryId: string, at: number): string => {
  const n = at + 1;
  // The first 255 keep the ids they always had. Later ones carry their number further in and end in 00, which no
  // earlier id does, so the two never meet.
  if (n <= 0xff) return `${entryId.slice(0, 34)}${n.toString(16).padStart(2, "0")}`;
  return `${entryId.slice(0, 24)}${n.toString(16).padStart(4, "0")}${entryId.slice(28, 34)}00`;
};

/**
 * The screenings of a daily report as the web saves them: one row per patient, tied to the report and carrying its
 * facility and day. `reportId` is the report they belong to, which for a correction is the earlier report.
 */
export function toEyeScreeningRows(answers: Answers, report: ReturnType<typeof toEyeDailyRow>, reportId: string, context: BuildContext) {
  return eyeScreenings(answers).map((item, at) => ({
    id: screeningId(context.entryId, at),
    project_id: report.project_id,
    report_id: reportId,
    facility_id: report.facility_id,
    facility_name: report.facility_name,
    state: report.state,
    lga: report.lga,
    report_date: report.report_date,
    patient_label: item.label,
    sex: item.sex,
    age_band: item.age_band,
    wg_ss: { ...item.record, completed_at: context.completedAt },
    has_disability: item.record.hasDisability,
    disability_domains: item.record.disabilityDomains,
    created_by: context.userId,
  }));
}

/** Whether these answers correct a report already sent for the facility and day, rather than start a new one. */
export const isEyeCorrection = (answers: Answers): boolean => answers["correction"] === "correct";

// ---------- Patient screening row ----------

/** One patient's WG-SS screening, classified by the web's own rule (a lot of difficulty or cannot do = disability). */
export function toEyeWgRow(answers: Answers, facility: FacilityRow | null, context: BuildContext) {
  const name = (facility?.name ?? textOf(answers, "facility_name", 200) ?? "").trim();
  if (!name) throw new SpecialProblem("Select the reporting facility.");
  const date = dayOf(answers, "report_date");
  if (!date) throw new SpecialProblem("Enter the report date.");
  if (date > lagosToday()) throw new SpecialProblem("The report date cannot be in the future.");
  const label = textOf(answers, "patient_label", 80);
  if (!label) throw new SpecialProblem("Enter the patient's name or initials.");
  const sex = answers["sex"];
  if (sex !== "m" && sex !== "f") throw new SpecialProblem("Choose the patient's sex.");
  const band = AGE_BANDS.find((item) => item.key === answers["age_band"]);
  if (!band) throw new SpecialProblem("Choose the patient's age band.");
  const wg = wgAnswersOf(answers, "wg_");
  if (!wgComplete(wg)) throw new SpecialProblem("Answer all six Washington Group questions.");
  const record = { ...buildWgRecord(wg), completed_at: context.completedAt };
  return {
    id: context.entryId,
    project_id: context.projectId,
    report_id: null,
    facility_id: facility?.id ?? null,
    facility_name: name,
    state: facility?.state || textOf(answers, "state", 120) || null,
    lga: facility?.lga || textOf(answers, "lga", 120) || null,
    report_date: date,
    patient_label: label,
    sex,
    age_band: band.key,
    wg_ss: record,
    has_disability: record.hasDisability,
    disability_domains: record.disabilityDomains,
    created_by: context.userId,
  };
}

// ---------- ACSM and SBC rows ----------

const amountOf = (answers: Answers, key: string): number | null => {
  const value = answers[key];
  if (empty(value)) return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000_000_000) throw new SpecialProblem(`"${key}" must be a number of 0 or more.`);
  return n;
};

/** What an ACSM and an SBC report share: where, when, which indicator, and how far the target was met. */
function indicatorReport(answers: Answers, context: BuildContext, indicator: { value: string; level: string; unit: string }, category: string, levels: readonly { value: string }[]) {
  const state = textOf(answers, "state", 120);
  if (!state) throw new SpecialProblem("Select the State.");
  const period = textOf(answers, "reporting_period", 60);
  if (!period) throw new SpecialProblem("Choose the reporting period.");
  const officer = textOf(answers, "officer", 200);
  if (!officer) throw new SpecialProblem("Enter the responsible officer.");
  const target = amountOf(answers, "target") ?? 0;
  if (!(target > 0)) throw new SpecialProblem("Enter a target above zero.");
  const actual = amountOf(answers, "actual");
  if (actual === null) throw new SpecialProblem("Enter what was achieved.");
  const level = textOf(answers, "indicator_level", 40);
  const achievement = computeAchievement(target, actual);
  const gps = pointOf(answers, "gps");
  return {
    id: context.entryId,
    project_id: context.projectId,
    created_by: context.userId,
    reporting_period: period,
    reporting_level: textOf(answers, "reporting_level", 40) ?? "state",
    state,
    lga: textOf(answers, "lga", 120) ?? "",
    ward: textOf(answers, "ward", 120) ?? "",
    community: textOf(answers, "community", 200) ?? "",
    category,
    indicator: indicator.value,
    indicator_level: level && levels.some((item) => item.value === level) ? level : indicator.level,
    unit_of_measure: indicator.unit,
    target_value: target,
    actual_achieved: actual,
    achievement_pct: achievement,
    status: statusFromAchievement(achievement),
    responsible_officer: officer,
    data_source: textOf(answers, "data_source", 120) ?? "",
    date_reported: dayOf(answers, "date_reported"),
    narrative_progress: textOf(answers, "narrative", 5000) ?? "",
    contribution_story: textOf(answers, "story", 5000) ?? "",
    key_challenges: textOf(answers, "challenges", 5000) ?? "",
    actions_next_steps: textOf(answers, "actions", 5000) ?? "",
    evidence: [] as unknown[],
    gps_lat: gps?.lat ?? null,
    gps_lng: gps?.lng ?? null,
    submission_status: "finalized",
  };
}

export function toAcsmRow(answers: Answers, context: BuildContext) {
  const indicator = findAcsmIndicator(textOf(answers, "indicator", 80) ?? "");
  const category = indicator ? categoryOfIndicator(indicator.value) : undefined;
  if (!indicator || !category) throw new SpecialProblem("Choose the indicator.");
  // Each breakdown the indicator carries, kept as the web keeps it: the typed figure, or empty.
  const dimensions: Record<string, Record<string, string>> = {};
  for (const key of indicator.disaggregations) {
    const dimension = DISAGG_DIMENSIONS[key];
    if (!dimension) continue;
    dimensions[key] = Object.fromEntries(dimension.buckets.map((bucket) => [bucket.key, String(countOf(answers, bucketId(key, bucket.key)) ?? "")]));
  }
  const figure = (dimension: string, bucket: string) => Number(dimensions[dimension]?.[bucket]) || 0;
  return {
    ...indicatorReport(answers, context, indicator, category, ACSM_LEVELS),
    female_count: figure("gender", "female"),
    male_count: figure("gender", "male"),
    age_under18: figure("age_group", "under18"),
    age_18_35: figure("age_group", "a18_35"),
    age_35_plus: figure("age_group", "a35plus"),
    disaggregation: { targetGroup: textOf(answers, "target_group", 300) ?? "", dimensions },
  };
}

export function toSbcRow(answers: Answers, context: BuildContext) {
  const indicator = findSbcIndicator(textOf(answers, "indicator", 80) ?? "");
  const category = indicator ? (Object.keys(SBC_INDICATORS) as SbcCategory[]).find((key) => SBC_INDICATORS[key].some((item) => item.value === indicator.value)) : undefined;
  if (!indicator || !category) throw new SpecialProblem("Choose the indicator.");
  return {
    ...indicatorReport(answers, context, indicator, category, SBC_LEVELS),
    stakeholder_type: textOf(answers, "stakeholder", 120) ?? "",
    engagement_type: textOf(answers, "engagement", 120) ?? "",
    communication_channel: textOf(answers, "channel", 120) ?? "",
    reach_type: textOf(answers, "reach_type", 40) ?? "direct",
    female_count: countOf(answers, "female") ?? 0,
    male_count: countOf(answers, "male") ?? 0,
    age_under18: countOf(answers, "age_under18") ?? 0,
    age_18_35: countOf(answers, "age_18_35") ?? 0,
    age_35_plus: countOf(answers, "age_35_plus") ?? 0,
  };
}

// ---------- See Clear row ----------

export function toSeeclearRow(answers: Answers, context: BuildContext) {
  const gps = pointOf(answers, "gps");
  if (!gps) throw new SpecialProblem("Capture the GPS location at the facility.");
  const yesNo = (prefix: string, questions: YesNoQ[]): YesNoAnswers => Object.fromEntries(questions.map((item) => [item.key, answers[`${prefix}${item.key}`] === "yes" ? "yes" : answers[`${prefix}${item.key}`] === "no" ? "no" : ""]));
  const general = yesNo("gen_", GENERAL_QUESTIONS);
  const equipment: EquipAnswers = {};
  for (const item of EQUIPMENT_ITEMS) {
    const status = answers[`eq_${item.key}`];
    if (typeof status === "string" && status in EQUIP_STATUS_META) equipment[item.key] = status as EquipStatus;
  }
  const scores = computeScores(general, yesNo("", HR_QUESTIONS), yesNo("", INFRA_QUESTIONS), equipment);
  const evidence: Record<string, string> = {};
  for (const item of SEECLEAR_EVIDENCE) {
    const path = answers[`evidence_${item.slot}`];
    if (typeof path === "string" && path) evidence[item.slot] = path;
  }
  const challenges = listOf(answers, "challenge_list");
  const status = textOf(answers, "functional_status", 40);
  return {
    id: context.entryId,
    monitor_id: context.userId,
    date_of_visit: dayOf(answers, "date_of_visit"),
    state: textOf(answers, "state", 120),
    lga: textOf(answers, "lga", 120),
    ward: textOf(answers, "ward", 120),
    community: textOf(answers, "community", 200),
    facility_name: textOf(answers, "facility_name", 200),
    facility_level: textOf(answers, "facility_level", 40),
    ownership: textOf(answers, "ownership", 40),
    functional_status: status,
    is_functional: general["functional"] === "yes" || status === "fully",
    staff_on_duty: countOf(answers, "staff_on_duty"),
    focal_name: textOf(answers, "focal_name", 200),
    focal_designation: textOf(answers, "focal_designation", 200),
    focal_phone: textOf(answers, "focal_phone", 40),
    team_members: SEECLEAR_TEAM_SLOTS.flatMap((slot) => {
      const name = textOf(answers, `team_${slot}_name`, 200);
      return name ? [{ name, role: textOf(answers, `team_${slot}_role`, 200) ?? "" }] : [];
    }),
    gps_lat: gps.lat,
    gps_lng: gps.lng,
    gps_accuracy: gps.accuracy,
    general,
    hr_score: scores.hr.score,
    hr_max: scores.hr.max,
    infra_score: scores.infra.score,
    infra_max: scores.infra.max,
    equipment,
    equip_score: scores.equip.score,
    equip_max: scores.equip.max,
    essential_supplies: general["supplies"] === "yes",
    complete_records: general["records"] === "yes",
    referral_compliance: scores.overallPct >= 60,
    readiness_score: scores.overallPct,
    overall_score: scores.overallPct,
    challenges,
    recommendations: listOf(answers, "recommendation_list"),
    remarks: textOf(answers, "remarks", 5000),
    officer_signature: textOf(answers, "officer_signature", 200),
    incharge_signature: textOf(answers, "incharge_signature", 200),
    critical_gap: challenges[0] ?? null,
    evidence,
    status: "sent",
    submission_uuid: context.entryId,
    client_submitted_at: context.completedAt,
  };
}

// ---------- SARMAAN checklist answers ----------

/** The checklist as the web saves it: the answers by name, plus the rates it works out. */
export function toSarmaanData(answers: Answers): { data: Record<string, unknown>; location: { lat: number; lng: number } | null } {
  const planned = countOf(answers, ACSM_FIELD.teamsPlanned) ?? 0;
  const went = countOf(answers, ACSM_FIELD.teamsWentOut) ?? 0;
  const notOut = Math.max(0, planned - went);
  if (notOut > 0 && !textOf(answers, ACSM_FIELD.teamReason)) throw new SpecialProblem("Enter the reason at least one team did not go out.");
  const rows = Array.from({ length: AWARENESS_SAMPLE_SIZE }).map((_, index) => index + 1);
  const rate = (column: string) => {
    const answered = rows.filter((row) => !empty(answers[`aw_${row}_${column}`]));
    if (!answered.length) return 0;
    return Math.round((answered.filter((row) => answers[`aw_${row}_${column}`] === "Yes").length / answered.length) * 100);
  };
  const gps = pointOf(answers, ACSM_FIELD.gps);
  return {
    data: {
      ...answers,
      [ACSM_FIELD.teamsNotOut]: notOut,
      [ACSM_FIELD.deploymentRate]: planned > 0 ? Math.round((went / planned) * 100) : 0,
      [ACSM_FIELD.awarenessRate]: rate("heard"),
      [ACSM_FIELD.ageKnowledge]: rate("knows_age"),
      [ACSM_FIELD.freeMedicineKnowledge]: rate("knows_free"),
    },
    location: gps ? { lat: gps.lat, lng: gps.lng } : null,
  };
}

// ---------- SAIRF row ----------

export function toIrfRow(code: string, answers: Answers, context: BuildContext) {
  const form = irfForm(code);
  if (!form) throw new SpecialProblem("This form is no longer offered.");
  const gps = pointOf(answers, "gps");
  if (!gps) throw new SpecialProblem("Capture the GPS location.");
  const month = textOf(answers, "reporting_month", 7) ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new SpecialProblem("Choose the reporting month.");
  const level = answers["reporting_level"] === "state" ? "state" : "lga";
  const direct: Record<string, unknown> = {};
  const free: Record<string, unknown> = {};
  for (const field of form.groups.flatMap((item) => item.fields)) {
    let value: unknown = field.type === "number" ? countOf(answers, field.key) : field.type === "date" ? dayOf(answers, field.key) : field.type === "boolean" ? yes(answers, field.key) : textOf(answers, field.key, 5000);
    if (field.type === "select" && value === OTHER_OPTION) value = textOf(answers, `${field.key}__other`, 500) ?? OTHER_OPTION;
    if (field.column) direct[field.column] = value;
    else free[field.key] = value;
  }
  const evidence = IRF_PHOTO_SLOTS.flatMap((slot) => {
    const path = answers[`photo_${slot}`];
    if (typeof path !== "string" || !path) return [];
    if (answers[`informed_${slot}`] !== true || typeof answers[`consent_${slot}`] !== "string") throw new SpecialProblem("Every activity picture needs its signed consent form and the informed-consent confirmation.");
    return [
      {
        path,
        caption: textOf(answers, `caption_${slot}`, 500),
        consent: true,
        informed_consent: true,
        consent_form_path: answers[`consent_${slot}`] as string,
        consent_form_name: null,
        consented_at: context.completedAt,
      },
    ];
  });
  const ministry = form.perMinistry ? (answers["ministry"] === OTHER_OPTION ? textOf(answers, "ministry_other", 300) : textOf(answers, "ministry", 300)) : null;
  return {
    id: context.entryId,
    project_id: context.projectId,
    created_by: context.userId,
    form_category: form.id,
    reporting_level: level,
    ministry_department: ministry,
    reporting_period: getReportingMonthOptions().find((option) => option.value === month)?.label ?? month,
    reporting_month: `${month}-01`,
    state: textOf(answers, "state", 120),
    lga: level === "lga" ? textOf(answers, "lga", 120) : null,
    ward: level === "lga" ? textOf(answers, "ward", 120) : null,
    focal_person_phone: textOf(answers, "focal_person_phone", 40),
    narrative: textOf(answers, "narrative", 10000),
    gps_lat: gps.lat,
    gps_lng: gps.lng,
    submission_status: "submitted",
    evidence,
    answers: free,
    ...direct,
  };
}
