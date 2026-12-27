// Server-only helpers for the mobile app's Livelihood operations.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import { readGate, type GraduationGate } from "@/lib/programmeModule/graduation";
import { scoreLivelihood, type TargetingResult } from "@/lib/programmeModule/livelihoodScoring";
import type { BeneficiaryRow } from "@/lib/programmeModule/types";

import { isLivelihoodComponent, type PathwayFacts } from "./mobile-livelihood";
import { loadRecordsAccess, loadRecordsSetup, type RecordsAccessFacts } from "./mobile-records.server";

type Client = SupabaseClient<Database>;
type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

export interface LivelihoodContext {
  facts: RecordsAccessFacts;
  /** Every livelihood programme area of the project, by key. */
  componentKeys: string[];
  component: { key: string; label: string };
}

/**
 * The project's Livelihood programme area and what the caller may do in it. Refuses a project without one,
 * a caller who may not open records, and one limited to other programme areas.
 */
export async function loadLivelihood(supabase: Client, userId: string, projectId: string): Promise<LivelihoodContext> {
  const [setup, facts] = await Promise.all([loadRecordsSetup(supabase, projectId), loadRecordsAccess(supabase, userId, projectId)]);
  const areas = setup.components.filter((component) => isLivelihoodComponent(component));
  const component = areas.find((item) => !facts.components || facts.components.includes(item.key));
  if (!areas.length) throw apiError(404, "Livelihood is not set up for this project");
  if (!component || !facts.access.viewRecords || facts.facilityStaff) throw apiError(403, "Your account is not set up for Livelihood on this project");
  return { facts, componentKeys: areas.map((item) => item.key), component: { key: component.key, label: component.label } };
}

export interface PathwayRow {
  id: string;
  case_id: string;
  full_name: string;
  village: string | null;
  ward: string | null;
  lga: string | null;
  state: string | null;
  facts: PathwayFacts;
  reason: string | null;
}

function toPathwayRow(row: Database["public"]["Functions"]["livelihood_pathway_rows"]["Returns"][number]): PathwayRow {
  const gate = isObject(row.gate) ? row.gate : {};
  const recorded: PathwayFacts["recorded"] = {};
  if (isObject(row.stages)) {
    for (const [name, value] of Object.entries(row.stages)) {
      if (isObject(value)) recorded[name] = { n: typeof value["n"] === "number" ? value["n"] : 0, last: text(value["last"]) };
    }
  }
  return {
    id: row.id,
    case_id: row.case_id,
    full_name: row.full_name,
    village: row.village,
    ward: row.ward,
    lga: row.lga,
    state: row.state,
    reason: text(gate["reason"]),
    facts: { status: text(gate["status"]), mappedAt: text(gate["mapped_at"]), decidedAt: text(gate["decided_at"]), assessed: row.assessed, verified: row.verified, recorded },
  };
}

const PAGE = 1000;
/** Follow-up lists are worked out over the people on the pathway; beyond this many the lists stop growing. */
const MOST = 5000;

/** Everyone on the project's Graduation pathway the caller may see. */
export async function pathwayRows(supabase: Client, projectId: string, componentKeys: string[]): Promise<PathwayRow[]> {
  const rows: PathwayRow[] = [];
  for (let from = 0; from < MOST; from += PAGE) {
    const { data, error } = await supabase
      .rpc("livelihood_pathway_rows", { _project: projectId, _components: componentKeys })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data.map(toPathwayRow));
    if (data.length < PAGE) break;
  }
  return rows;
}

export async function pathwayRow(supabase: Client, projectId: string, componentKeys: string[], beneficiaryId: string): Promise<PathwayRow | null> {
  const { data, error } = await supabase.rpc("livelihood_pathway_rows", { _project: projectId, _components: componentKeys, _beneficiary: beneficiaryId });
  if (error) throw error;
  return data[0] ? toPathwayRow(data[0]) : null;
}

/** The person's record as the caller may see it; 404 when they may not. */
export async function loadPerson(supabase: Client, beneficiaryId: string) {
  const { data, error } = await supabase.from("beneficiaries").select("*").eq("id", beneficiaryId).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "Record not found");
  return data;
}

type Person = Awaited<ReturnType<typeof loadPerson>>;

/** Scores a person as the web app does: the answers given, plus what the clinical record and home visits already say. */
export async function scorePerson(supabase: Client, person: Person, answers: Record<string, unknown>): Promise<TargetingResult> {
  const [clinical, visits] = await Promise.all([
    supabase.from("ntd_morbidity_records").select("stage, acute_attacks_last_year, surgery_status").eq("beneficiary_id", person.id).limit(200),
    supabase.from("beneficiary_home_visits").select("outcome").eq("beneficiary_id", person.id).eq("status", "completed").limit(200),
  ]);
  if (clinical.error) throw clinical.error;
  if (visits.error) throw visits.error;
  const stages = clinical.data.map((row) => Number(/stage_(\d)/.exec(row.stage ?? "")?.[1] ?? 0));
  return scoreLivelihood({
    beneficiary: person as unknown as BeneficiaryRow,
    answers,
    morbidityStage: Math.max(0, ...stages) || null,
    acuteAttacks: Math.max(0, ...clinical.data.map((row) => row.acute_attacks_last_year ?? 0)),
    surgeryPending: clinical.data.some((row) => row.surgery_status === "referred" || row.surgery_status === "scheduled"),
    homeVisitOutcomes: visits.data.map((row) => row.outcome).filter((value): value is string => !!value),
  });
}

export async function latestAssessment(supabase: Client, beneficiaryId: string) {
  const { data, error } = await supabase
    .from("livelihood_assessments")
    .select("id, opportunity_id, answers, vulnerability_score, readiness_score, priority_band, recommended_package, decision, decision_notes, assessed_on")
    .eq("beneficiary_id", beneficiaryId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data[0] ?? null;
}

export const gateOf = (person: Person): GraduationGate | null => readGate(isObject(person.profile) ? person.profile : null);

/** Saves a Graduation step through the database's own permission gate; its refusal reaches the phone in words. */
export async function saveGate(supabase: Client, beneficiaryId: string, gate: GraduationGate): Promise<void> {
  const { error } = await supabase.rpc("save_graduation_gate", { _beneficiary: beneficiaryId, _gate: JSON.parse(JSON.stringify(gate)) });
  if (error) throw apiError(403, error.message || "This Graduation step could not be saved");
}
