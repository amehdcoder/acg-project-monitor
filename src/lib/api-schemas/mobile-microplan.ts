// The Geospatial Microplanning form as the mobile app fills it in, and how its answers become a microplan entry.
// Mirrors src/components/Microplanning/MicroplanEntryForm.tsx, its look included (MicroplanWizardChrome,
// microplanArtwork and the .microplan-* styles): keep them in step.
// Installed phone builds depend on these shapes: change them additively (see the expo-backend-api skill).
import { z } from "zod/v4";

import bankDirectory from "@/lib/microplanning/nigeriaBanks.json";

import { cddLegacyColumns, validatedCddDetails, validatedMicroplanBanking } from "../../../supabase/functions/_shared/microplanBanking";

import { MobileFormDesign, MobileFormTheme, MobileGroup, type MobileGroupShape, type MobileQuestionShape } from "./mobile";

/** Raised whenever the questions below change, so phones holding the form are offered the update. */
export const MICROPLAN_FORM_VERSION = "2027-01-10T00:00:00.000Z";
export const MICROPLAN_FORM_NAME = "Geospatial Microplanning form";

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
  // The web form's look and its bank list. Added later: an older app version reads the form without them.
  theme: MobileFormTheme.nullable().default(null),
  design: MobileFormDesign.nullable().default(null),
  /** The bank names offered for every bank question; any other name can still be typed. */
  banks: z.array(z.string()).default([]),
});

/** A facility or settlement the GRID3 lists hold for a ward, with where it is when known. */
export const MicroplanPlace = z.object({ name: z.string(), lat: z.number().nullable(), lng: z.number().nullable() });
export const MicroplanWardPlaces = z.object({ facilities: z.array(MicroplanPlace), settlements: z.array(MicroplanPlace) });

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
/** A yes/no the web draws as a switch that starts off; an older app version lists it as Yes and No. */
const toggle = (id: string, label: string, extra: Extra = {}) => choice(id, label, YES_NO, { appearance: "toggle", ...extra });
/** The small heading inside a section, as above the web's banking boxes. */
const subheading = (id: string, label: string, icon: string | null, relevant: string | null = null): MobileQuestionShape => q(id, "note", label, { appearance: "subheading", icon, relevant });

// Icons are named "ios|android": an SF Symbol and the Material Symbol that stands for it.
const ICON = {
  calendar: "calendar|calendar_month",
  building: "building.2|apartment",
  people: "person.2|group",
  pin: "mappin.and.ellipse|location_on",
  access: "figure.roll|accessible",
  eye: "eye|visibility",
  clip: "checklist|checklist",
  leaf: "leaf|eco",
  bank: "building.columns|account_balance",
  person: "person|person",
} as const;

// The web form's colours (.microplan-entry): green, gold and earth section tones on a pale surface.
const GREEN = "#147B42";
const GOLD = "#F5B800";
const EARTH = "#8B4C18";
const INK = "#0F1D48";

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
  // The marks in front of each choice are the web form's own.
  terrain_type: [
    ["flat", "🌾 Flat"],
    ["hilly", "⛰️ Hilly"],
    ["mountainous", "🏔️ Mountainous"],
    ["riverine", "🌊 Riverine"],
    ["swampy", "🏝️ Swampy"],
    ["desert", "🏜️ Desert"],
    ["forest", "🌲 Forest"],
  ],
  accessibility: [
    ["accessible", "✅ Accessible"],
    ["hard_to_reach", "⚠️ Hard to Reach"],
    ["inaccessible", "🚫 Inaccessible"],
    ["seasonal", "🌧️ Seasonal Access"],
  ],
  security_clearance: [
    ["cleared", "🟢 Cleared"],
    ["partial", "🟡 Partial"],
    ["not_cleared", "🔴 Not Cleared"],
    ["unknown", "⚪ Unknown"],
  ],
} satisfies Record<string, [string, string][]>;

/** How many CDDs the form's own sections hold, for app versions that cannot add more; newer ones add any number. */
export const MICROPLAN_CDD_SLOTS = 3;
/** The most CDDs one entry carries. */
export const MICROPLAN_CDD_MAX = 50;
/** Stands for an item's number (a CDD, a settlement) in the section the phone repeats. */
const N = "{n}";
/** The most settlements one community's entry carries, and the most CDDs each of them names. */
export const MICROPLAN_SETTLEMENT_MAX = 50;
export const MICROPLAN_SETTLEMENT_CDD_MAX = 10;
// A community with settlements records its terrain, people and CDDs settlement by settlement, never for itself.
const HAS_SETTLEMENTS = "${has_settlements} = 'yes'";
const NO_SETTLEMENTS = "${has_settlements} != 'yes'";

const ACCOUNT = { pattern: "^[0-9]{10}$", constraintMessage: "Enter exactly 10 digits for a Nigerian account number." } as const;
/** The three banking boxes under their heading, as the web's MicroplanBankingFields. */
function banking(prefix: string, kind: string, relevant: string | null = null): MobileQuestionShape[] {
  return [
    subheading(`${prefix}banking`, `${kind} banking details · Optional`, ICON.bank, relevant),
    q(`${prefix}account_name`, "text", `${kind} Account Name`, { relevant }),
    q(`${prefix}account_number`, "text", `${kind} Account Number`, { relevant, hint: "10-digit account number", ...ACCOUNT }),
    q(`${prefix}bank`, "text", `${kind} Bank`, { relevant, appearance: "combo", suggest: "banks" }),
  ];
}

/** One CDD's card: name, phone and bank details. `n` is the CDD's number, or the mark the phone replaces. */
function cddSection(n: string): MobileGroupShape {
  return {
    id: `cdd_${n}`,
    label: `CDD ${n}`,
    relevant: `${NO_SETTLEMENTS} and \${cdd_count} >= ${n}`,
    repeat: false,
    design: { style: "panel", color: "#8a6500", icon: ICON.person, subtitle: "Name, phone number and account details" },
    questions: [q(`cdd${n}_name`, "text", "CDD Name"), q(`cdd${n}_phone`, "text", "Phone Number"), ...banking(`cdd${n}_`, "CDD")],
  };
}

/** The kind of MDA the entry plans for: it decides which age groups the population is asked in. */
export const MICROPLAN_MDA_TYPES: [string, string][] = [
  ["trachoma", "Trachoma MDA"],
  ["standard", "Standard MDA"],
];
const TRACHOMA_MDA = "${mda_type} = 'trachoma'";
const STANDARD_MDA = "${mda_type} != 'trachoma'";

const AGE_IDS = ["estimated_children_0_4", "estimated_children_5_14", "estimated_adults_15_plus"];
const TRACHOMA_AGE_IDS = ["trachoma_0_5_months", "trachoma_6m_6y", "trachoma_7_14y", "trachoma_15_plus"];
const DISABILITY_IDS = ["pwd_visual", "pwd_hearing", "pwd_physical", "pwd_intellectual", "pwd_communication", "pwd_selfcare", "pwd_albinism"];

/**
 * One settlement of a community: its own details, terrain, people, disability and CDDs on one screen, every
 * question named "s<number>_" and the community form's own name. `n` is the settlement's number, or the mark the
 * phone replaces.
 */
function settlementSection(n: string): MobileGroupShape {
  const p = `s${n}_`;
  const trachoma = TRACHOMA_MDA;
  const hasCdd = `\${${p}has_cdd} = 'yes'`;
  const cdds = Array.from({ length: MICROPLAN_SETTLEMENT_CDD_MAX }, (_, at) => {
    const k = at + 1;
    const shown = `${hasCdd} and \${${p}cdd_count} >= ${k}`;
    return [
      subheading(`${p}cdd${k}`, `CDD ${k}`, ICON.person, shown),
      q(`${p}cdd${k}_name`, "text", "CDD Name", { relevant: shown, required: true }),
      q(`${p}cdd${k}_phone`, "text", "Phone Number", { relevant: shown }),
      ...banking(`${p}cdd${k}_`, "CDD", shown),
    ];
  }).flat();
  return {
    id: `su_${n}`,
    label: `Settlement ${n}`,
    relevant: `${HAS_SETTLEMENTS} and \${settlement_count} >= ${n}`,
    repeat: false,
    design: { style: "panel", color: GOLD, icon: ICON.pin, subtitle: "Its details, terrain, population, disability and CDDs", image: "microplan-settlement" },
    questions: [
      subheading(`${p}about`, "Settlement information", ICON.pin),
      q(`${p}settlement_name`, "text", "Settlement Name", { required: true, appearance: "combo", suggest: "settlement", fills: `${p}settlement_gps`, clears: [`${p}settlement_gps`, `${p}settlement_distance_to_flhf_km`], hint: "Search the ward's settlements, or type a new name" }),
      q(`${p}settlement_mai_unguwa`, "text", "Mai Unguwa"),
      q(`${p}settlement_distance_to_flhf_km`, "number", "Distance to FLHF (KM)", { min: 0, max: 2000, unit: "km", hint: "Worked out from the two GPS points once both are captured", derive: { kind: "distance", points: [`${p}settlement_gps`, "flhf_gps"], note: "Haversine distance from GPS coordinates" } }),
      q(`${p}settlement_gps`, "geopoint", "Settlement GPS", { required: true, appearance: "manual", hint: "Capture this while you are in the settlement, or type the latitude and longitude" }),
      subheading(`${p}terrain`, "Terrain & accessibility", ICON.pin),
      choice(`${p}terrain_type`, "Type of Terrain", CHOICES.terrain_type),
      choice(`${p}accessibility`, "Accessibility", CHOICES.accessibility),
      choice(`${p}security_clearance`, "Security Clearance", CHOICES.security_clearance),
      subheading(`${p}population`, "Estimated population", ICON.people),
      count(`${p}estimated_total_population`, "Total Population", { hint: "Worked out from the age groups, or enter it yourself", derive: { kind: "sum", sums: [TRACHOMA_AGE_IDS.map((id) => p + id), AGE_IDS.map((id) => p + id)], note: "Sum of age groups" } }),
      count(`${p}estimated_children_0_4`, "Children 0-4 yrs", { relevant: STANDARD_MDA }),
      count(`${p}estimated_children_5_14`, "Children 5-14 yrs", { relevant: STANDARD_MDA }),
      count(`${p}estimated_adults_15_plus`, "Adults 15+ yrs", { relevant: STANDARD_MDA }),
      count(`${p}trachoma_0_5_months`, "0 - 5 Months", { relevant: trachoma }),
      count(`${p}trachoma_6m_6y`, "6 Months - 6 Years", { relevant: trachoma }),
      count(`${p}trachoma_7_14y`, "7 - 14 Years", { relevant: trachoma }),
      count(`${p}trachoma_15_plus`, "15+ Years", { relevant: trachoma }),
      count(`${p}trachoma_1_9_male`, "Male · 5–9 years", { relevant: trachoma }),
      count(`${p}trachoma_1_9_female`, "Female · 5–9 years", { relevant: trachoma }),
      count(`${p}number_of_households`, "Number of Households"),
      subheading(`${p}disability`, "Disability disaggregation (by type)", ICON.access),
      count(`${p}pwd_total`, "Total Persons with Disability", { hint: "Worked out from the types below, or enter it yourself", derive: { kind: "sum", sums: [DISABILITY_IDS.map((id) => p + id)], note: "Sum of disability types" } }),
      count(`${p}pwd_visual`, "Visual / Seeing"),
      count(`${p}pwd_hearing`, "Hearing"),
      count(`${p}pwd_physical`, "Physical / Mobility"),
      count(`${p}pwd_intellectual`, "Intellectual / Cognitive"),
      count(`${p}pwd_communication`, "Communication / Speech"),
      count(`${p}pwd_selfcare`, "Self-care"),
      count(`${p}pwd_albinism`, "Albinism"),
      subheading(`${p}cdds`, "CDD information", ICON.clip),
      toggle(`${p}has_cdd`, "Does this settlement have a CDD?"),
      count(`${p}cdd_count`, "How many CDDs?", { relevant: hasCdd, required: true, min: 1, max: MICROPLAN_SETTLEMENT_CDD_MAX, hint: "Each CDD is asked for below with their phone and account details" }),
      ...cdds,
      toggle(`${p}cdd_from_community`, "CDD(s) from Community/Settlement", { relevant: hasCdd }),
    ],
  };
}

/** Every settlement's name, GPS and distance: emptied with the place they were picked for. */
const SETTLEMENT_PLACE_CLEARS = Array.from({ length: MICROPLAN_SETTLEMENT_MAX }, (_, at) => [`s${at + 1}_settlement_name`, `s${at + 1}_settlement_gps`, `s${at + 1}_settlement_distance_to_flhf_km`]).flat();

// What the web empties when the place changes: everything picked for the old place.
const PLACE_CLEARS = ["flhf_name", "flhf_account_name", "flhf_account_number", "flhf_bank", "community_name", "settlement_name", "flhf_gps", "settlement_gps", "community_distance_to_flhf_km", "settlement_distance_to_flhf_km", ...SETTLEMENT_PLACE_CLEARS];
const AGES = AGE_IDS;
const TRACHOMA_AGES = TRACHOMA_AGE_IDS;
const DISABILITIES = DISABILITY_IDS;

// The web's eleven illustrated sections (microplanArtwork): picture, number, description and tone.
const SECTIONS: { id: string; label: string; description: string; tone: string; icon: string }[] = [
  { id: "campaign", label: "Campaign & Year", description: "Year of microplanning and campaign details", tone: GOLD, icon: ICON.calendar },
  { id: "admin", label: "Administrative Hierarchy", description: "State, LGA and Ward selection", tone: GREEN, icon: ICON.building },
  { id: "flhf", label: "Frontline Health Facility (FLHF)", description: "Select facility and capture location", tone: EARTH, icon: ICON.building },
  { id: "community", label: "Community Information", description: "Community details and leadership", tone: GREEN, icon: ICON.people },
  { id: "settlement", label: "Settlement Information", description: "Settlement, main landmark and distance", tone: GOLD, icon: ICON.pin },
  { id: "terrain", label: "Terrain & Accessibility", description: "Physical terrain and access details", tone: EARTH, icon: ICON.pin },
  { id: "population", label: "Estimated Population (Standard)", description: "Population estimates by age group", tone: GREEN, icon: ICON.people },
  { id: "trachoma", label: "Estimated Population (Trachoma)", description: "Population by trachoma age group", tone: GREEN, icon: ICON.eye },
  { id: "disability", label: "Disability Disaggregation (by Type)", description: "Estimated number of persons with disability", tone: EARTH, icon: ICON.access },
  { id: "cdd", label: "CDD Information", description: "Community Directed Distributor details", tone: GOLD, icon: ICON.clip },
  { id: "notes", label: "Additional Notes", description: "Any other relevant information", tone: EARTH, icon: ICON.leaf },
];

/** The sections answered for the community itself only when it has no settlements under it. */
const WHOLE_COMMUNITY = new Set(["settlement", "terrain", "population", "disability", "trachoma", "cdd"]);

/** The eleven sections of the web form, in its order, then a card per CDD. State, LGA and Ward get their choices on the phone. */
export function microplanGroups(): MobileGroupShape[] {
  const questions: Record<string, MobileQuestionShape[]> = {
    campaign: [
      count("year_of_microplanning", "Year of Microplanning", { required: true, min: 2000, max: 2100, initial: "{year}" }),
      choice("campaign_type", "Campaign Type", CHOICES.campaign_type, { initial: "ntd" }),
      choice("population_source", "Source of Population Data", CHOICES.population_source),
      choice("mda_type", "Type of MDA", MICROPLAN_MDA_TYPES, { required: true, appearance: "buttons", hint: "Trachoma MDA asks the population in the trachoma age groups; Standard MDA asks it in the standard age groups" }),
    ],
    admin: [
      q("state", "select_one", "State", { required: true, clears: PLACE_CLEARS }),
      q("lga", "select_one", "LGA", { required: true, cascadeParentId: "state", clears: PLACE_CLEARS }),
      q("ward", "select_one", "Ward", { required: true, cascadeParentId: "lga", clears: PLACE_CLEARS }),
    ],
    flhf: [
      q("flhf_name", "text", "Name of FLHF", { required: true, appearance: "combo", suggest: "flhf", fills: "flhf_gps", hint: "Search the ward's facilities, or type the name on its signboard", clears: ["flhf_account_name", "flhf_account_number", "flhf_bank"] }),
      q("flhf_incharge_name", "text", "FLHF In-charge Name"),
      q("flhf_incharge_phone", "text", "FLHF In-charge Phone Number"),
      ...banking("flhf_", "FLHF"),
      q("flhf_gps", "geopoint", "FLHF GPS", { required: true, appearance: "manual", hint: "Capture this while you are at the facility, or type the latitude and longitude" }),
    ],
    community: [
      q("community_name", "text", "Community Name", { required: true }),
      toggle("has_settlements", "Does this community have settlements under it?", { hint: "Turn this on to record the population, disability, CDDs and terrain settlement by settlement instead of for the community" }),
      count("settlement_count", "How many settlements?", { relevant: HAS_SETTLEMENTS, required: true, min: 1, max: MICROPLAN_SETTLEMENT_MAX, hint: "Each settlement gets a screen of its own after this one; more can be added there" }),
      q("community_leader_name", "text", "Community Leader"),
      q("community_leader_phone", "text", "Community Leader's Phone Number"),
      q("community_distance_to_flhf_km", "number", "Distance to FLHF (KM)", { min: 0, max: 2000, unit: "km", hint: "Worked out from the two GPS points once both are captured", derive: { kind: "distance", points: ["community_gps", "flhf_gps"], note: "Haversine distance from GPS coordinates" } }),
      q("community_gps", "geopoint", "Community GPS", { required: true, appearance: "manual", hint: "Capture this while you are in the community, or type the latitude and longitude" }),
    ],
    settlement: [
      q("settlement_name", "text", "Settlement Name", { appearance: "combo", suggest: "settlement", fills: "settlement_gps", clears: ["settlement_gps", "settlement_distance_to_flhf_km"], hint: "Search the ward's settlements, or type a new name" }),
      q("settlement_mai_unguwa", "text", "Mai Unguwa"),
      q("settlement_distance_to_flhf_km", "number", "Distance to FLHF (KM)", { min: 0, max: 2000, unit: "km", hint: "Worked out from the two GPS points once both are captured", derive: { kind: "distance", points: ["settlement_gps", "flhf_gps"], note: "Haversine distance from GPS coordinates" } }),
      q("settlement_gps", "geopoint", "Settlement GPS", { required: true, appearance: "manual", relevant: "${settlement_name}", hint: "Capture this while you are in the settlement, or type the latitude and longitude" }),
    ],
    terrain: [choice("terrain_type", "Type of Terrain", CHOICES.terrain_type), choice("accessibility", "Accessibility", CHOICES.accessibility), choice("security_clearance", "Security Clearance", CHOICES.security_clearance)],
    population: [
      count("estimated_total_population", "Total Population", { hint: "Worked out from the age groups, or enter it yourself", derive: { kind: "sum", sums: [AGES], note: "Sum of age groups" } }),
      count("estimated_children_0_4", "Children 0-4 yrs"),
      count("estimated_children_5_14", "Children 5-14 yrs"),
      count("estimated_adults_15_plus", "Adults 15+ yrs"),
      count("number_of_households", "Number of Households"),
    ],
    disability: [
      count("pwd_total", "Total Persons with Disability", { hint: "Worked out from the types below, or enter it yourself", derive: { kind: "sum", sums: [DISABILITIES], note: "Sum of disability types" } }),
      count("pwd_visual", "Visual / Seeing"),
      count("pwd_hearing", "Hearing"),
      count("pwd_physical", "Physical / Mobility"),
      count("pwd_intellectual", "Intellectual / Cognitive"),
      count("pwd_communication", "Communication / Speech"),
      count("pwd_selfcare", "Self-care"),
      count("pwd_albinism", "Albinism"),
    ],
    trachoma: [
      count("trachoma_0_5_months", "0 - 5 Months"),
      count("trachoma_6m_6y", "6 Months - 6 Years"),
      count("trachoma_7_14y", "7 - 14 Years"),
      count("trachoma_15_plus", "15+ Years"),
      // Shown only: the entry's total is worked out again when it is saved.
      count("trachoma_total", "Total Population", { hint: "Worked out from the four age groups", derive: { kind: "sum", sums: [TRACHOMA_AGES], note: "Auto-calculated", locked: true } }),
      // Kept under its own name so the standard section's answer never shows here; saved as the households.
      count("trachoma_households", "Number of Households"),
      subheading("trachoma_sex", "Children 5–9 years · sex disaggregation (Optional)", null),
      count("trachoma_1_9_male", "Male · 5–9 years"),
      count("trachoma_1_9_female", "Female · 5–9 years"),
    ],
    cdd: [
      count("cdd_count", "Number of CDDs", { max: MICROPLAN_CDD_MAX, appearance: "adder", hint: "Add each CDD individually with their phone and account details" }),
      toggle("cdd_from_community", "CDD(s) from Community/Settlement"),
    ],
    notes: [q("notes", "textarea", "Notes")],
  };
  const sections = SECTIONS.map(
    (section, at): MobileGroupShape => ({
      id: section.id,
      label: section.label,
      // The population is asked once: in the trachoma age groups for a Trachoma MDA, in the standard ones otherwise.
      relevant: section.id === "trachoma" ? `${NO_SETTLEMENTS} and ${TRACHOMA_MDA}` : section.id === "population" ? `${NO_SETTLEMENTS} and ${STANDARD_MDA}` : WHOLE_COMMUNITY.has(section.id) ? NO_SETTLEMENTS : null,
      repeat: false,
      questions: questions[section.id] ?? [],
      design: { style: "panel", badge: String(at + 1 - (at > 6 ? 1 : 0)), color: section.tone, subtitle: section.description, image: `microplan-${section.id}` },
    }),
  );
  const cards = Array.from({ length: MICROPLAN_CDD_SLOTS }, (_, at) => cddSection(String(at + 1)));
  // The first settlement follows the community's own settlement section; the phone makes the rest.
  return sections.flatMap((section) => (section.id === "cdd" ? [section, ...cards] : section.id === "settlement" ? [section, settlementSection("1")] : [section]));
}

const everySettlement = (id: string): string[] => Array.from({ length: MICROPLAN_SETTLEMENT_MAX }, (_, at) => `s${at + 1}_${id}`);

/** The web form's page on the phone: its title, the eleven steps with their icons, and the screen once it is saved. */
export function microplanDesign(): z.input<typeof MobileFormDesign> {
  const cards = Array.from({ length: MICROPLAN_CDD_SLOTS }, (_, at) => `cdd_${at + 1}`);
  return {
    header: { from: "#ffffff", to: "#ffffff", ink: INK, accent: "#5b6b82", title: "New Microplan Entry", subtitle: "Plan, target and track frontline implementation", icon: ICON.clip },
    stepper: { kind: "chips", shape: "icons", done: "#d9efe3", doneInk: GREEN, active: GREEN, activeInk: "#ffffff", idle: "#e9eef3", idleInk: "#64748b" },
    // Named as the web's step track: the section's first word.
    steps: SECTIONS.map((section) => ({ label: section.label.split(" ")[0] ?? section.label, icon: section.icon, groups: section.id === "cdd" ? ["cdd", ...cards] : section.id === "settlement" ? ["settlement", "su_1"] : [section.id] })),
    nextColor: GREEN,
    finishColor: GREEN,
    repeats: [
      { count: "cdd_count", template: cddSection(N), slots: MICROPLAN_CDD_SLOTS, max: MICROPLAN_CDD_MAX, min: 0, add: "Add CDD", remove: `Remove CDD ${N}` },
      { count: "settlement_count", template: settlementSection(N), slots: 1, max: MICROPLAN_SETTLEMENT_MAX, min: 1, add: "Add another settlement", remove: `Remove settlement ${N}` },
    ],
    done: {
      title: "Entry added",
      message: "It is now on the Geo Microplanning dashboard.",
      again: "New entry",
      color: GREEN,
      tint: "#dcf1e5",
      facts: ["state", "lga", "ward", "flhf_name", "community_name"],
      items: [
        { label: "Settlements", color: INK, measure: { kind: "sum", ids: ["settlement_count"] } },
        { label: "Total population", color: GREEN, measure: { kind: "sum", ids: ["estimated_total_population", ...everySettlement("estimated_total_population")] } },
        { label: "Households", color: EARTH, measure: { kind: "sum", ids: ["number_of_households", ...everySettlement("number_of_households")] } },
        { label: "CDDs", color: "#b88a00", measure: { kind: "sum", ids: ["cdd_count", ...everySettlement("cdd_count")] } },
      ],
    },
  };
}

/** One look in light and dark, as the web form has. */
export function microplanTheme(): z.input<typeof MobileFormTheme> {
  const palette = { background: "#F4F8FB", foreground: INK, card: "#ffffff", primary: GREEN, accent: GOLD, headerBg: "#ffffff", headerText: INK, border: "#dbe5ee" };
  return { density: "comfortable", radius: 16, light: palette, dark: palette };
}

/** Everything of the form that is the same for every project. */
export function microplanFormBody() {
  return { name: MICROPLAN_FORM_NAME, questionCount: countMicroplanQuestions(), groups: microplanGroups(), theme: microplanTheme(), design: microplanDesign(), banks: bankDirectory.names };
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

/**
 * The CDDs an entry carries, by number. A form with "Add CDD" says how many (`cdd_count`); the earlier form
 * asked whether there was a second and a third.
 */
function cddSlots(answers: Answers): number[] {
  if (answers["cdd_count"] !== undefined && answers["cdd_count"] !== null && answers["cdd_count"] !== "") {
    const many = numberOf(answers, "cdd_count", 0, MICROPLAN_CDD_MAX, true) ?? 0;
    return Array.from({ length: many }, (_, at) => at + 1);
  }
  const second = answers["cdd_more"] === "yes";
  return [1, ...(second ? [2] : []), ...(second && answers["cdd_more2"] === "yes" ? [3] : [])];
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
    cdds = validatedCddDetails(
      cddSlots(answers).map((slot) => ({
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

  // The kind of MDA decides which age groups count; an entry from before the question keeps its trachoma switch.
  const mda = answers["mda_type"] === "trachoma" || answers["mda_type"] === "standard" ? answers["mda_type"] : null;
  const ages = mda === "trachoma" ? ([null, null, null] as const) : ([countOf(answers, "estimated_children_0_4"), countOf(answers, "estimated_children_5_14"), countOf(answers, "estimated_adults_15_plus")] as const);
  const withTrachoma = mda === "trachoma" || (mda === null && answers["trachoma_enabled"] === "yes");
  const households = (mda === "trachoma" ? countOf(answers, "trachoma_households") : null) ?? countOf(answers, "number_of_households");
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
    number_of_households: households,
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
    mda_type: mda,
    year_of_microplanning: numberOf(answers, "year_of_microplanning", 2000, 2100, true) ?? year,
    notes: textOf(answers, "notes", 5000),
  };
}

/** Answers the community form asks only when the community has no settlements; a settlement gives its own. */
const UNIT_KEYS = new Set([
  "settlement_name", "settlement_mai_unguwa", "settlement_gps", "settlement_distance_to_flhf_km", "terrain_type", "accessibility", "security_clearance",
  "estimated_total_population", ...AGE_IDS, "number_of_households", "pwd_total", ...DISABILITY_IDS, "trachoma_enabled", "trachoma_households", ...TRACHOMA_AGE_IDS, "trachoma_1_9_male", "trachoma_1_9_female",
  "cdd_count", "cdd_more", "cdd_more2", "cdd_from_community",
]);

/** How many settlements the entry says its community has; 0 for a community recorded as a whole. */
export function settlementCount(answers: Answers): number {
  if (answers["has_settlements"] !== "yes") return 0;
  const many = numberOf(answers, "settlement_count", 1, MICROPLAN_SETTLEMENT_MAX, true);
  if (many === null) throw new MicroplanProblem("Say how many settlements the community has.");
  return many;
}

/** The answers of one settlement as the community form names them, on top of what every settlement shares. */
function settlementAnswers(shared: Answers, answers: Answers, n: number): Answers {
  const out: Answers = { ...shared };
  const prefix = `s${n}_`;
  for (const [key, value] of Object.entries(answers)) if (key.startsWith(prefix)) out[key.slice(prefix.length)] = value;
  const hasCdd = out["has_cdd"] === "yes";
  delete out["has_cdd"];
  if (hasCdd && numberOf(out, "cdd_count", 1, MICROPLAN_SETTLEMENT_CDD_MAX, true) === null) throw new MicroplanProblem("Say how many CDDs it has, or turn the CDD switch off.");
  if (!hasCdd) {
    out["cdd_count"] = 0;
    delete out["cdd_from_community"];
  }
  return out;
}

/** How the dashboard tells a community recorded by its settlements from its settlements (as the Kobo form's entries). */
export interface MicroplanMark {
  kind: "community" | "settlement";
  /** The id of the community's own entry, shared by its settlements. */
  community_key: string;
  measure_scope: "settlement_rollup" | "settlement";
  settlement_index?: number;
}

/** The mark of each entry `toMicroplanRows` gives, in its order; none for a community recorded as a whole. */
export function microplanMarks(ids: string[]): (MicroplanMark | null)[] {
  const key = ids[0] ?? "";
  if (ids.length < 2) return ids.map(() => null);
  return ids.map((_, at) => (at === 0 ? { kind: "community", community_key: key, measure_scope: "settlement_rollup" } : { kind: "settlement", community_key: key, measure_scope: "settlement", settlement_index: at - 1 }));
}

/**
 * The entries one finished form makes. A community recorded as a whole makes one. A community with settlements
 * makes its own entry, holding who and where it is and no figures, then one per settlement with that settlement's
 * terrain, people, disability and CDDs: the shape the dashboard already reads for the Kobo form, so nobody is
 * counted twice and each settlement is drawn at its own GPS.
 */
export function toMicroplanRows(answers: Answers, year = new Date().getFullYear()): ReturnType<typeof toMicroplanRow>[] {
  const many = settlementCount(answers);
  if (many === 0) return [toMicroplanRow(answers, year)];
  const shared: Answers = {};
  for (const [key, value] of Object.entries(answers)) if (!UNIT_KEYS.has(key) && !/^cdd\d+_/.test(key) && !/^s\d+_/.test(key)) shared[key] = value;
  const community = toMicroplanRow({ ...shared, cdd_count: 0 }, year);
  if (community.community_latitude === null) throw new MicroplanProblem("Capture the community's GPS: a community with settlements needs its own position.");
  const seen = new Map<string, number>();
  const settlements = Array.from({ length: many }, (_, at) => {
    const n = at + 1;
    const name = textOf(answers, `s${n}_settlement_name`, 200);
    const label = `Settlement ${n}${name ? ` (${name})` : ""}`;
    if (!name) throw new MicroplanProblem(`${label}: enter the settlement's name.`);
    const earlier = seen.get(name.toLowerCase());
    if (earlier) throw new MicroplanProblem(`${label} has the same name as settlement ${earlier}. Each settlement of a community needs its own name.`);
    seen.set(name.toLowerCase(), n);
    try {
      const row = toMicroplanRow(settlementAnswers(shared, answers, n), year);
      if (row.settlement_latitude === null) throw new MicroplanProblem("capture its GPS, so it is drawn where it is and not at the community.");
      // As the Kobo form's settlements: the distance that counts is the settlement's own.
      return { ...row, community_distance_to_flhf_km: row.settlement_distance_to_flhf_km };
    } catch (error) {
      if (error instanceof MicroplanProblem) throw new MicroplanProblem(`${label}: ${error.message}`);
      throw error;
    }
  });
  return [community, ...settlements];
}

/**
 * The id of each entry a form makes: the form's own for the first, and for every further one (its settlements) one
 * worked out from it, the same each time, so sending a form again never adds a settlement twice.
 */
export async function microplanRowIds(entryId: string, many: number): Promise<string[]> {
  const ids = [entryId];
  for (let n = 2; n <= many; n++) {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${entryId.toLowerCase()}:settlement:${n}`))).slice(0, 16);
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    ids.push(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`);
  }
  return ids;
}

export function countMicroplanQuestions(): number {
  return microplanGroups().reduce((sum, group) => sum + group.questions.filter((question) => question.type !== "note").length, 0);
}
