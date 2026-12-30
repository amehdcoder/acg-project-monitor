// A community recorded by the settlements under it, on the web form. Each settlement carries its own details,
// terrain, people, disability and CDDs and is saved as an entry of its own beside the community's entry, which holds
// who and where the community is and no figures: the shape the dashboard already reads for the Kobo form
// (supabase/functions/_shared/microplanSettlements.ts), so nobody is counted twice and each settlement is drawn at
// its own GPS. Mirrors `toMicroplanRows` in src/lib/api-schemas/mobile-microplan.ts (the phone's form).
import { cddLegacyColumns, validatedCddDetails, type CddDetail } from "@/lib/microplanning/banking";

export const SETTLEMENT_MAX = 50;
const COUNT_MAX = 100_000_000;

export const SETTLEMENT_AGE_FIELDS = ["estimated_children_0_4", "estimated_children_5_14", "estimated_adults_15_plus"] as const;
export const SETTLEMENT_TRACHOMA_AGE_FIELDS = ["trachoma_0_5_months", "trachoma_6m_6y", "trachoma_7_14y", "trachoma_15_plus"] as const;
export const SETTLEMENT_DISABILITY_FIELDS = ["pwd_visual", "pwd_hearing", "pwd_physical", "pwd_intellectual", "pwd_communication", "pwd_selfcare", "pwd_albinism"] as const;
const COUNT_FIELDS = [
  "estimated_total_population",
  ...SETTLEMENT_AGE_FIELDS,
  "number_of_households",
  "pwd_total",
  ...SETTLEMENT_DISABILITY_FIELDS,
  ...SETTLEMENT_TRACHOMA_AGE_FIELDS,
  "trachoma_1_9_male",
  "trachoma_1_9_female",
] as const;
export type SettlementCountField = (typeof COUNT_FIELDS)[number];

export type SettlementUnit = Record<SettlementCountField, number | null> & {
  /** Keeps a card the same card while others are added or removed. */
  key: string;
  settlement_name: string;
  settlement_mai_unguwa: string;
  settlement_latitude: number | null;
  settlement_longitude: number | null;
  settlement_distance_to_flhf_km: number | null;
  terrain_type: string;
  accessibility: string;
  security_clearance: string;
  trachoma_enabled: boolean;
  has_cdd: boolean;
  cdd_details: CddDetail[];
  cdd_from_community: boolean;
};

let made = 0;
export function blankSettlementUnit(): SettlementUnit {
  made += 1;
  return {
    key: `${Date.now().toString(36)}-${made}`,
    settlement_name: "",
    settlement_mai_unguwa: "",
    settlement_latitude: null,
    settlement_longitude: null,
    settlement_distance_to_flhf_km: null,
    terrain_type: "",
    accessibility: "",
    security_clearance: "",
    ...(Object.fromEntries(COUNT_FIELDS.map((field) => [field, null])) as Record<SettlementCountField, number | null>),
    trachoma_enabled: false,
    has_cdd: false,
    cdd_details: [],
    cdd_from_community: false,
  };
}

/** Whether anything was entered for a settlement, so it is not dropped without asking. */
export function settlementHasData(unit: SettlementUnit): boolean {
  return (
    !!unit.settlement_name.trim() ||
    !!unit.settlement_mai_unguwa.trim() ||
    unit.settlement_latitude !== null ||
    unit.settlement_longitude !== null ||
    !!unit.terrain_type ||
    !!unit.accessibility ||
    !!unit.security_clearance ||
    COUNT_FIELDS.some((field) => unit[field] !== null) ||
    unit.cdd_details.some((cdd) => Object.values(cdd).some((value) => String(value ?? "").trim()))
  );
}

/** The list at the number asked for: blank settlements added at the end, or the last ones taken off. */
export function resizeSettlementUnits(units: SettlementUnit[], count: number): SettlementUnit[] {
  const want = Math.max(1, Math.min(SETTLEMENT_MAX, Math.floor(count) || 1));
  if (units.length >= want) return units.slice(0, want);
  return [...units, ...Array.from({ length: want - units.length }, blankSettlementUnit)];
}

const sum = (values: (number | null)[]): number => values.reduce<number>((total, value) => total + (value ?? 0), 0);

/** The kind of MDA an entry plans for: it decides which age groups the population is asked in. */
export type MdaType = "trachoma" | "standard";

/** A settlement's people: its age groups for the kind of MDA (trachoma or standard) when recorded, else the figure typed. */
export function settlementPopulation(unit: SettlementUnit): number | null {
  if (unit.trachoma_enabled) {
    const trachoma = sum(SETTLEMENT_TRACHOMA_AGE_FIELDS.map((field) => unit[field]));
    return trachoma > 0 ? trachoma : unit.estimated_total_population;
  }
  const ages = sum(SETTLEMENT_AGE_FIELDS.map((field) => unit[field]));
  return ages > 0 ? ages : unit.estimated_total_population;
}

export function settlementDisability(unit: SettlementUnit): number | null {
  const types = sum(SETTLEMENT_DISABILITY_FIELDS.map((field) => unit[field]));
  return types > 0 ? types : unit.pwd_total;
}

export function settlementTotals(units: SettlementUnit[]) {
  return {
    population: sum(units.map(settlementPopulation)),
    households: sum(units.map((unit) => unit.number_of_households)),
    disability: sum(units.map(settlementDisability)),
    cdds: units.reduce((total, unit) => total + (unit.has_cdd ? unit.cdd_details.length : 0), 0),
  };
}

export const settlementLabel = (unit: SettlementUnit, at: number): string => `Settlement ${at + 1}${unit.settlement_name.trim() ? ` (${unit.settlement_name.trim()})` : ""}`;

/** What one settlement still needs before it can be saved, without its label; null when it is complete. */
export function settlementUnitProblem(unit: SettlementUnit): string | null {
  if (!unit.settlement_name.trim()) return "enter the settlement's name.";
  for (const field of COUNT_FIELDS) {
    const value = unit[field];
    if (value !== null && (!Number.isSafeInteger(value) || value < 0 || value > COUNT_MAX)) return "population, household and disability figures must be whole numbers of zero or more.";
  }
  const { settlement_latitude: lat, settlement_longitude: lng, settlement_distance_to_flhf_km: km } = unit;
  if (lat === null || lng === null) return "capture its GPS, so it is drawn where it is and not at the community.";
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return "the latitude must be from -90 to 90 and the longitude from -180 to 180.";
  if (km !== null && (!Number.isFinite(km) || km < 0 || km > 2000)) return "the distance to the FLHF must be from 0 to 2000 km.";
  const people = settlementPopulation(unit);
  const disabled = settlementDisability(unit);
  if (people !== null && disabled !== null && disabled > people) return "more persons with disability than people were entered.";
  if (unit.has_cdd) {
    if (!unit.cdd_details.length) return "add its CDD, or turn the CDD switch off.";
    if (unit.cdd_details.some((cdd) => !cdd.name.trim())) return "enter each CDD's name.";
    try {
      validatedCddDetails(unit.cdd_details);
    } catch (error) {
      return error instanceof Error ? error.message : "the CDD details are not valid.";
    }
  }
  return null;
}

/** What must be put right before the settlements are saved, with the settlement it is in; null when all is well. */
export function settlementProblem(units: SettlementUnit[]): { index: number; message: string } | null {
  if (!units.length) return { index: 0, message: "Say how many settlements the community has." };
  if (units.length > SETTLEMENT_MAX) return { index: SETTLEMENT_MAX, message: `One community takes at most ${SETTLEMENT_MAX} settlements in one entry.` };
  const seen = new Map<string, number>();
  for (const [index, unit] of units.entries()) {
    const label = settlementLabel(unit, index);
    const name = unit.settlement_name.trim().toLowerCase();
    const earlier = name ? seen.get(name) : undefined;
    if (earlier !== undefined) return { index, message: `${label} has the same name as settlement ${earlier + 1}. Each settlement of a community needs its own name.` };
    if (name) seen.set(name, index);
    const problem = settlementUnitProblem(unit);
    if (problem) return { index, message: `${label}: ${problem}` };
  }
  return null;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

/** A settlement's distance to the facility: from the two GPS points when both are known, else the figure typed. */
export function settlementDistance(unit: SettlementUnit, flhfLat: number | null, flhfLng: number | null): number | null {
  if (unit.settlement_latitude !== null && unit.settlement_longitude !== null && flhfLat !== null && flhfLng !== null) return haversineKm(unit.settlement_latitude, unit.settlement_longitude, flhfLat, flhfLng);
  return unit.settlement_distance_to_flhf_km;
}

/** A new record id; every browser the app runs in can make one. */
export function newEntryId(): string {
  const made = (crypto as { randomUUID?: () => string }).randomUUID?.();
  if (made) return made;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** How the dashboard tells a community recorded by its settlements from its settlements. */
export interface SettlementMark {
  kind: "community" | "settlement";
  community_key: string;
  measure_scope: "settlement_rollup" | "settlement";
  settlement_index?: number;
}

const NO_FIGURES = Object.fromEntries(COUNT_FIELDS.map((field) => [field, null])) as Record<SettlementCountField, null>;

/**
 * The entries one community with settlements makes, each with its id and its mark: the community's own first,
 * without figures, then one per settlement with that settlement's details, terrain, people, disability and CDDs in
 * place of the community's. `idOf` gives the id of the community ("community") or of a settlement (its key), the
 * same each time it is asked, so saving again after a failure adds nothing twice. Call after `settlementProblem`
 * finds nothing.
 */
/** What every entry of a community shares: who and where it is. */
export interface SettlementBase {
  state: string;
  lga: string;
  ward: string;
  flhf_name: string;
  community_name: string;
  flhf_latitude: number | null;
  flhf_longitude: number | null;
}

export function settlementEntries<T extends SettlementBase>(base: T, units: SettlementUnit[], idOf: (slot: string) => string) {
  const key = idOf("community");
  const community = {
    ...base,
    ...NO_FIGURES,
    settlement_name: "",
    settlement_mai_unguwa: "",
    settlement_latitude: null as number | null,
    settlement_longitude: null as number | null,
    settlement_distance_to_flhf_km: null as number | null,
    terrain_type: "",
    accessibility: "",
    security_clearance: "",
    cdd_details: [] as CddDetail[],
    ...cddLegacyColumns([]),
    cdd_from_community: false,
    id: key,
    ame_microplan: { kind: "community", community_key: key, measure_scope: "settlement_rollup" } as SettlementMark,
  };
  const settlements = units.map((unit, index) => {
    const cdds = unit.has_cdd ? validatedCddDetails(unit.cdd_details) : [];
    const withTrachoma = unit.trachoma_enabled;
    const distance = settlementDistance(unit, base.flhf_latitude, base.flhf_longitude);
    return {
      ...community,
      settlement_name: unit.settlement_name.trim(),
      settlement_mai_unguwa: unit.settlement_mai_unguwa.trim(),
      settlement_latitude: unit.settlement_latitude,
      settlement_longitude: unit.settlement_longitude,
      settlement_distance_to_flhf_km: distance,
      // As the Kobo form's settlements: the distance that counts is the settlement's own.
      community_distance_to_flhf_km: distance,
      terrain_type: unit.terrain_type,
      accessibility: unit.accessibility,
      security_clearance: unit.security_clearance,
      estimated_total_population: settlementPopulation(unit),
      estimated_children_0_4: withTrachoma ? null : unit.estimated_children_0_4,
      estimated_children_5_14: withTrachoma ? null : unit.estimated_children_5_14,
      estimated_adults_15_plus: withTrachoma ? null : unit.estimated_adults_15_plus,
      number_of_households: unit.number_of_households,
      pwd_total: settlementDisability(unit),
      pwd_visual: unit.pwd_visual,
      pwd_hearing: unit.pwd_hearing,
      pwd_physical: unit.pwd_physical,
      pwd_intellectual: unit.pwd_intellectual,
      pwd_communication: unit.pwd_communication,
      pwd_selfcare: unit.pwd_selfcare,
      pwd_albinism: unit.pwd_albinism,
      trachoma_0_5_months: withTrachoma ? unit.trachoma_0_5_months : null,
      trachoma_6m_6y: withTrachoma ? unit.trachoma_6m_6y : null,
      trachoma_7_14y: withTrachoma ? unit.trachoma_7_14y : null,
      trachoma_15_plus: withTrachoma ? unit.trachoma_15_plus : null,
      trachoma_1_9_male: withTrachoma ? unit.trachoma_1_9_male : null,
      trachoma_1_9_female: withTrachoma ? unit.trachoma_1_9_female : null,
      cdd_details: cdds,
      ...cddLegacyColumns(cdds),
      cdd_from_community: unit.has_cdd && unit.cdd_from_community,
      id: idOf(unit.key),
      ame_microplan: { kind: "settlement", community_key: key, measure_scope: "settlement", settlement_index: index } as SettlementMark,
    };
  });
  return [community, ...settlements];
}

export type SettlementEntry = ReturnType<typeof settlementEntries<SettlementBase>>[number];
