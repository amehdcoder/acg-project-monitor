// The Geospatial Microplanning "New Entry" form as the mobile app fills it in, and how its answers become a
// microplan entry. Mirrors src/components/Microplanning/MicroplanEntryForm.tsx: keep the two in step.
// Installed phone builds depend on these shapes: change them additively (see the expo-backend-api skill).
import { z } from "zod/v4";

import { cddLegacyColumns, validatedCddDetails, validatedMicroplanBanking } from "../../../supabase/functions/_shared/microplanBanking";

import { MobileGroup, type MobileGroupShape, type MobileQuestionShape } from "./mobile";

/** Raised whenever the questions below change, so phones holding the form are offered the update. */
export const MICROPLAN_FORM_VERSION = "2027-01-05T00:00:00.000Z";
export const MICROPLAN_FORM_NAME = "Geo Microplanning — New Entry";

/** State → LGA → wards the project works in. */
export type Places = Record<string, Record<string, string[]>>;

export const MicroplanFormSummary = z.object({
  projectId: z.uuid(),
  projectName: z.string(),
  name: z.string(),
  questionCount: z.number(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const MicroplanForm = MicroplanFormSummary.extend({
  /** The State, LGA and Ward choices; the phone fills them into the three location questions. */
  places: z.record(z.string(), z.record(z.string(), z.array(z.string()))),
  groups: z.array(MobileGroup),
});

export interface ProjectScope {
  states: string[];
  lgas: string[];
  wards: string[];
}

/** Narrows the national list to the project's States, LGAs ("State|LGA") and Wards ("State|LGA|Ward"); empty means all. */
export function scopedPlaces(all: Places, scope: ProjectScope): Places {
  const states = new Set(scope.states);
  const lgas = new Set(scope.lgas);
  const wards = new Set(scope.wards);
  const out: Places = {};
  for (const state of Object.keys(all).sort()) {
    if (states.size && !states.has(state)) continue;
    const byLga: Record<string, string[]> = {};
    for (const [lga, list] of Object.entries(all[state] ?? {})) {
      // The database's rule (`microplan_place_in_project_scope`): a level limits a place only where something
      // under its parent was singled out, as long as that parent is itself listed.
      const lgaListed = lgas.has(`${state}|${lga}`);
      const stateHasLgas = [...lgas].some((key) => key.startsWith(`${state}|`));
      if (lgas.size && !lgaListed && !(states.has(state) && !stateHasLgas)) continue;
      const lgaHasWards = [...wards].some((key) => key.startsWith(`${state}|${lga}|`));
      const open = (states.has(state) || lgaListed) && !lgaHasWards;
      const kept = wards.size && !open ? list.filter((ward) => wards.has(`${state}|${lga}|${ward}`)) : list;
      if (kept.length) byLga[lga] = kept;
    }
    if (Object.keys(byLga).length) out[state] = byLga;
  }
  return out;
}

type Extra = Partial<MobileQuestionShape>;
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
const choice = (id: string, label: string, options: [string, string][], extra: Extra = {}) =>
  q(id, "select_one", label, { options: options.map(([value, text]) => ({ value, label: text, parentValue: null })), ...extra });
const YES_NO: [string, string][] = [
  ["yes", "Yes"],
  ["no", "No"],
];

const CHOICES = {
  campaign_type: [
    ["ntd", "NTD (MDA)"],
    ["polio", "Polio (SIA)"],
    ["malaria", "Malaria (ITN/IRS)"],
    ["routine_immunization", "Routine Immunization"],
    ["covid19", "COVID-19 Vaccination"],
    ["nutrition", "Nutrition"],
    ["other", "Other"],
  ],
  population_source: [
    ["census", "National Census"],
    ["cdd_census_census_update", "CDD Census/Census Update"],
    ["projected", "Census Projection"],
    ["community_leader", "Community Leader Estimate"],
    ["health_facility", "Health Facility Records"],
    ["household_listing", "Household Listing"],
    ["survey", "Survey/Study"],
    ["other", "Other"],
  ],
  terrain_type: [
    ["flat", "Flat"],
    ["hilly", "Hilly"],
    ["mountainous", "Mountainous"],
    ["riverine", "Riverine"],
    ["swampy", "Swampy"],
    ["desert", "Desert"],
    ["forest", "Forest"],
  ],
  accessibility: [
    ["accessible", "Accessible"],
    ["hard_to_reach", "Hard to Reach"],
    ["inaccessible", "Inaccessible"],
    ["seasonal", "Seasonal Access"],
  ],
  security_clearance: [
    ["cleared", "Cleared"],
    ["partial", "Partial"],
    ["not_cleared", "Not Cleared"],
    ["unknown", "Unknown"],
  ],
} satisfies Record<string, [string, string][]>;

/** How many CDDs the phone form has room for; the web form takes any number. */
export const MICROPLAN_CDD_SLOTS = 3;

function cddQuestions(slot: number, relevant: string | null): MobileQuestionShape[] {
  const n = slot === 1 ? "CDD" : `CDD ${slot}`;
  return [
    q(`cdd${slot}_name`, "text", `${n} name`, { relevant }),
    q(`cdd${slot}_phone`, "text", `${n} phone number`, { relevant }),
    q(`cdd${slot}_account_name`, "text", `${n} account name`, { relevant }),
    q(`cdd${slot}_account_number`, "text", `${n} account number`, { relevant, hint: "Exactly 10 digits" }),
    q(`cdd${slot}_bank`, "text", `${n} bank`, { relevant }),
  ];
}

/** The eleven sections of the web form, in its order. State, LGA and Ward get their choices on the phone. */
export function microplanGroups(): MobileGroupShape[] {
  const trachoma = "${trachoma_enabled} = 'yes'";
  const group = (id: string, label: string, questions: MobileQuestionShape[]): MobileGroupShape => ({ id, label, relevant: null, repeat: false, questions });
  return [
    group("campaign", "Campaign & Year", [
      count("year_of_microplanning", "Year of Microplanning", { required: true, min: 2000, max: 2100, hint: "For example 2026" }),
      choice("campaign_type", "Campaign Type", CHOICES.campaign_type, { hint: "NTD (MDA) is used when this is left blank" }),
      choice("population_source", "Source of Population Data", CHOICES.population_source),
    ]),
    group("admin", "Administrative Hierarchy", [
      q("state", "select_one", "State", { required: true }),
      q("lga", "select_one", "LGA", { required: true, cascadeParentId: "state" }),
      q("ward", "select_one", "Ward", { required: true, cascadeParentId: "lga" }),
    ]),
    group("flhf", "Frontline Health Facility (FLHF)", [
      q("flhf_name", "text", "Name of FLHF", { required: true, hint: "Type the facility's name as it is written on its signboard" }),
      q("flhf_incharge_name", "text", "FLHF In-charge Name"),
      q("flhf_incharge_phone", "text", "FLHF In-charge Phone"),
      q("flhf_gps", "geopoint", "FLHF GPS", { required: true, hint: "Capture this while you are at the facility" }),
      q("flhf_account_name", "text", "FLHF account name"),
      q("flhf_account_number", "text", "FLHF account number", { hint: "Exactly 10 digits" }),
      q("flhf_bank", "text", "FLHF bank"),
    ]),
    group("community", "Community Information", [
      q("community_name", "text", "Community Name", { required: true }),
      q("community_leader_name", "text", "Community Leader"),
      q("community_leader_phone", "text", "Leader Phone"),
      q("community_gps", "geopoint", "Community GPS", { required: true, hint: "Capture this while you are in the community" }),
      q("community_distance_to_flhf_km", "number", "Distance to FLHF (KM)", { min: 0, max: 2000, unit: "km", hint: "Leave blank to work it out from the two GPS points" }),
    ]),
    group("settlement", "Settlement Information", [
      q("settlement_name", "text", "Settlement Name"),
      q("settlement_mai_unguwa", "text", "Mai Unguwa"),
      q("settlement_gps", "geopoint", "Settlement GPS", { required: true, relevant: "${settlement_name}", hint: "Capture this while you are in the settlement" }),
      q("settlement_distance_to_flhf_km", "number", "Distance to FLHF (KM)", { min: 0, max: 2000, unit: "km", hint: "Leave blank to work it out from the two GPS points" }),
    ]),
    group("terrain", "Terrain & Accessibility", [
      choice("terrain_type", "Type of Terrain", CHOICES.terrain_type),
      choice("accessibility", "Accessibility", CHOICES.accessibility),
      choice("security_clearance", "Security Clearance", CHOICES.security_clearance),
    ]),
    group("population", "Estimated Population (Standard)", [
      count("estimated_children_0_4", "Children 0-4 yrs"),
      count("estimated_children_5_14", "Children 5-14 yrs"),
      count("estimated_adults_15_plus", "Adults 15+ yrs"),
      count("estimated_total_population", "Total Population", { hint: "Leave blank to use the sum of the age groups" }),
      count("number_of_households", "Number of Households"),
    ]),
    group("disability", "Disability Disaggregation (by Type)", [
      count("pwd_visual", "Visual / Seeing"),
      count("pwd_hearing", "Hearing"),
      count("pwd_physical", "Physical / Mobility"),
      count("pwd_intellectual", "Intellectual / Cognitive"),
      count("pwd_communication", "Communication / Speech"),
      count("pwd_selfcare", "Self-care"),
      count("pwd_albinism", "Albinism"),
      count("pwd_total", "Total Persons with Disability", { hint: "Leave blank to use the sum of the types" }),
    ]),
    group("trachoma", "Trachoma Age Disaggregation (Optional)", [
      choice("trachoma_enabled", "Record trachoma age groups?", YES_NO),
      count("trachoma_0_5_months", "0 - 5 Months", { relevant: trachoma }),
      count("trachoma_6m_6y", "6 Months - 6 Years", { relevant: trachoma }),
      count("trachoma_7_14y", "7 - 14 Years", { relevant: trachoma }),
      count("trachoma_15_plus", "15+ Years", { relevant: trachoma }),
      count("trachoma_1_9_male", "Male · 5–9 years", { relevant: trachoma }),
      count("trachoma_1_9_female", "Female · 5–9 years", { relevant: trachoma }),
    ]),
    group("cdd", "CDD Information", [
      choice("cdd_from_community", "Is the CDD from this community?", YES_NO),
      ...cddQuestions(1, null),
      choice("cdd_more", "Add a second CDD?", YES_NO),
      ...cddQuestions(2, "${cdd_more} = 'yes'"),
      choice("cdd_more2", "Add a third CDD?", YES_NO, { relevant: "${cdd_more} = 'yes'" }),
      ...cddQuestions(3, "${cdd_more} = 'yes' and ${cdd_more2} = 'yes'"),
    ]),
    group("notes", "Additional Notes", [q("notes", "textarea", "Notes")]),
  ];
}

/** Thrown with words the collector can act on; the route answers 400 with them. */
export class MicroplanProblem extends Error {}

type Answers = Record<string, unknown>;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function labelOf(key: string): string {
  for (const group of microplanGroups()) for (const question of group.questions) if (question.id === key) return question.label;
  return key;
}

function textOf(answers: Answers, key: string, max: number): string | null {
  const raw = answers[key];
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string" && typeof raw !== "number") throw new MicroplanProblem(`${labelOf(key)} must be text.`);
  const value = String(raw).trim();
  if (value.length > max) throw new MicroplanProblem(`${labelOf(key)} is too long.`);
  return value || null;
}

function numberOf(answers: Answers, key: string, min: number, max: number, whole: boolean): number | null {
  const raw = answers[key];
  if (raw === undefined || raw === null || raw === "") return null;
  const value = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
  if (!Number.isFinite(value) || value < min || value > max || (whole && !Number.isInteger(value))) {
    throw new MicroplanProblem(`${labelOf(key)} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max}.`);
  }
  return value;
}

const countOf = (answers: Answers, key: string) => numberOf(answers, key, 0, MAX_COUNT, true);

function choiceOf(answers: Answers, key: keyof typeof CHOICES): string | null {
  const value = textOf(answers, key, 60);
  if (value === null) return null;
  if (!CHOICES[key].some(([allowed]) => allowed === value)) throw new MicroplanProblem(`${labelOf(key)} has a choice the form does not offer.`);
  return value;
}

function pointOf(answers: Answers, key: string): { lat: number; lng: number; accuracy: number | null } | null {
  const raw = answers[key];
  if (raw === undefined || raw === null) return null;
  const point = raw as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof point !== "object" || typeof point.lat !== "number" || typeof point.lng !== "number" || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
    throw new MicroplanProblem(`${labelOf(key)} is not a valid position.`);
  }
  return { lat: point.lat, lng: point.lng, accuracy: typeof point.accuracy === "number" && point.accuracy >= 0 ? point.accuracy : null };
}

const sumOf = (values: (number | null)[]): number | null => (values.some((value) => value !== null) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null);

/**
 * Turns the phone's answers into the columns of one microplan entry, by the web form's rules: State, LGA, Ward,
 * FLHF and Community are needed, account numbers have ten digits, and totals follow the age groups when given.
 */
export function toMicroplanRow(answers: Answers, year = new Date().getFullYear()) {
  // The phone sends LGA as "State|LGA" and Ward as "State|LGA|Ward", so names that repeat stay unambiguous.
  const state = textOf(answers, "state", 100);
  const lgaKey = textOf(answers, "lga", 220);
  const wardKey = textOf(answers, "ward", 340);
  const flhf = textOf(answers, "flhf_name", 200);
  const community = textOf(answers, "community_name", 200);
  if (!state || !lgaKey || !wardKey || !flhf || !community) throw new MicroplanProblem("State, LGA, Ward, FLHF and Community are required.");
  const lgaParts = lgaKey.split("|");
  const wardParts = wardKey.split("|");
  const lga = lgaParts[lgaParts.length - 1] ?? "";
  const ward = wardParts[wardParts.length - 1] ?? "";
  if ((lgaParts.length > 1 && lgaParts[0] !== state) || (wardParts.length > 1 && (wardParts[0] !== state || wardParts[1] !== lga)) || !lga || !ward) {
    throw new MicroplanProblem("The LGA or Ward does not belong to the State chosen. Choose them again.");
  }

  let banking: ReturnType<typeof validatedMicroplanBanking>;
  let cdds: ReturnType<typeof validatedCddDetails>;
  try {
    banking = validatedMicroplanBanking({
      flhf_account_name: textOf(answers, "flhf_account_name", 500),
      flhf_account_number: textOf(answers, "flhf_account_number", 500),
      flhf_bank: textOf(answers, "flhf_bank", 500),
    });
    const second = answers["cdd_more"] === "yes";
    const slots = [1, ...(second ? [2] : []), ...(second && answers["cdd_more2"] === "yes" ? [3] : [])];
    cdds = validatedCddDetails(
      slots.map((slot) => ({
        name: textOf(answers, `cdd${slot}_name`, 500) ?? "",
        phone: textOf(answers, `cdd${slot}_phone`, 500) ?? "",
        account_name: textOf(answers, `cdd${slot}_account_name`, 500) ?? "",
        account_number: textOf(answers, `cdd${slot}_account_number`, 500) ?? "",
        bank: textOf(answers, `cdd${slot}_bank`, 500) ?? "",
      })),
    );
  } catch (error) {
    if (error instanceof MicroplanProblem) throw error;
    throw new MicroplanProblem(error instanceof Error ? error.message : "The banking details are not valid.");
  }

  const ages = [countOf(answers, "estimated_children_0_4"), countOf(answers, "estimated_children_5_14"), countOf(answers, "estimated_adults_15_plus")] as const;
  const withTrachoma = answers["trachoma_enabled"] === "yes";
  const trachoma = withTrachoma
    ? ([countOf(answers, "trachoma_0_5_months"), countOf(answers, "trachoma_6m_6y"), countOf(answers, "trachoma_7_14y"), countOf(answers, "trachoma_15_plus")] as const)
    : ([null, null, null, null] as const);
  const positive = (value: number | null) => (value !== null && value > 0 ? value : null);
  const total = positive(sumOf([...trachoma])) ?? positive(sumOf([...ages])) ?? countOf(answers, "estimated_total_population");

  const disability = ["pwd_visual", "pwd_hearing", "pwd_physical", "pwd_intellectual", "pwd_communication", "pwd_selfcare", "pwd_albinism"].map((key) => countOf(answers, key));
  const pwdTotal = countOf(answers, "pwd_total") ?? positive(sumOf(disability));

  const flhfPoint = pointOf(answers, "flhf_gps");
  const communityPoint = pointOf(answers, "community_gps");
  const settlementPoint = pointOf(answers, "settlement_gps");
  const distance = (key: string, point: typeof communityPoint) =>
    point && flhfPoint ? haversineKm(point.lat, point.lng, flhfPoint.lat, flhfPoint.lng) : numberOf(answers, key, 0, 2000, false);
  const fromCommunity = textOf(answers, "cdd_from_community", 10);

  return {
    state,
    lga,
    ward,
    flhf_name: flhf,
    flhf_incharge_name: textOf(answers, "flhf_incharge_name", 150),
    flhf_incharge_phone: textOf(answers, "flhf_incharge_phone", 30),
    flhf_account_name: banking.flhf_account_name,
    flhf_account_number: banking.flhf_account_number,
    flhf_bank: banking.flhf_bank,
    flhf_latitude: flhfPoint?.lat ?? null,
    flhf_longitude: flhfPoint?.lng ?? null,
    community_name: community,
    community_leader_name: textOf(answers, "community_leader_name", 150),
    community_leader_phone: textOf(answers, "community_leader_phone", 30),
    community_latitude: communityPoint?.lat ?? null,
    community_longitude: communityPoint?.lng ?? null,
    community_gps_accuracy: communityPoint?.accuracy ?? null,
    community_distance_to_flhf_km: distance("community_distance_to_flhf_km", communityPoint),
    settlement_name: textOf(answers, "settlement_name", 200),
    settlement_mai_unguwa: textOf(answers, "settlement_mai_unguwa", 150),
    settlement_latitude: settlementPoint?.lat ?? null,
    settlement_longitude: settlementPoint?.lng ?? null,
    settlement_distance_to_flhf_km: distance("settlement_distance_to_flhf_km", settlementPoint),
    terrain_type: choiceOf(answers, "terrain_type"),
    accessibility: choiceOf(answers, "accessibility"),
    security_clearance: choiceOf(answers, "security_clearance"),
    estimated_children_0_4: ages[0],
    estimated_children_5_14: ages[1],
    estimated_adults_15_plus: ages[2],
    estimated_total_population: total,
    number_of_households: countOf(answers, "number_of_households"),
    pwd_visual: disability[0] ?? null,
    pwd_hearing: disability[1] ?? null,
    pwd_physical: disability[2] ?? null,
    pwd_intellectual: disability[3] ?? null,
    pwd_communication: disability[4] ?? null,
    pwd_selfcare: disability[5] ?? null,
    pwd_albinism: disability[6] ?? null,
    pwd_total: pwdTotal,
    trachoma_0_5_months: trachoma[0],
    trachoma_6m_6y: trachoma[1],
    trachoma_7_14y: trachoma[2],
    trachoma_15_plus: trachoma[3],
    trachoma_1_9_male: withTrachoma ? countOf(answers, "trachoma_1_9_male") : null,
    trachoma_1_9_female: withTrachoma ? countOf(answers, "trachoma_1_9_female") : null,
    cdd_details: cdds,
    ...cddLegacyColumns(cdds),
    cdd_from_community: fromCommunity === null ? null : fromCommunity === "yes",
    campaign_type: choiceOf(answers, "campaign_type") ?? "ntd",
    population_source: choiceOf(answers, "population_source"),
    year_of_microplanning: numberOf(answers, "year_of_microplanning", 2000, 2100, true) ?? year,
    notes: textOf(answers, "notes", 5000),
  };
}

export function countMicroplanQuestions(): number {
  return microplanGroups().reduce((sum, group) => sum + group.questions.length, 0);
}
