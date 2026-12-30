// The Geospatial Microplanning form on the phone, as plain data: how its place choices are filled in from the
// downloaded copy, and the checks made before an entry is finalized. Mirrors the server's rules in
// src/lib/api-schemas/mobile-microplan.ts, so an entry finalized offline is not refused when it is sent.

/** State → LGA → wards the project works in, as downloaded with the form. */
export type Places = Record<string, Record<string, string[] | undefined> | undefined>;

interface Option {
  label: string;
  value: string;
  parentValue: string | null;
}

const PREFIX = "microplan-";
/** The form is kept on the phone once per project, under this id. */
export const microplanBlankId = (projectId: string): string => `${PREFIX}${projectId}`;
export const isMicroplanId = (id: string): boolean => id.startsWith(PREFIX);

/** LGAs are kept as "State|LGA" and wards as "State|LGA|Ward", so names that repeat across States stay apart. */
export function placeOptions(places: Places): { state: Option[]; lga: Option[]; ward: Option[] } {
  const state: Option[] = [];
  const lga: Option[] = [];
  const ward: Option[] = [];
  for (const stateName of Object.keys(places).sort()) {
    state.push({ label: stateName, value: stateName, parentValue: null });
    const lgas = places[stateName] ?? {};
    for (const lgaName of Object.keys(lgas).sort()) {
      const lgaKey = `${stateName}|${lgaName}`;
      lga.push({ label: lgaName, value: lgaKey, parentValue: stateName });
      for (const wardName of lgas[lgaName] ?? []) ward.push({ label: wardName, value: `${lgaKey}|${wardName}`, parentValue: lgaKey });
    }
  }
  return { state, lga, ward };
}

/** The bank names as the choices of a bank question: the name is both what is shown and what is kept. */
export const bankOptions = (banks: readonly string[]): Option[] => banks.map((name) => ({ label: name, value: name, parentValue: null }));

/** Gives the State, LGA and Ward questions their choices, and every bank question the list of banks. */
export function withPlaces<Q extends { id: string; options: Option[]; suggest?: string | null | undefined }, G extends { questions: Q[] }>(groups: G[], places: Places, banks: Option[] = []): G[] {
  const options = placeOptions(places);
  return groups.map((group) => ({
    ...group,
    questions: group.questions.map((question) =>
      question.id === "state" || question.id === "lga" || question.id === "ward" ? { ...question, options: options[question.id] } : question.suggest === "banks" && banks.length ? { ...question, options: banks } : question,
    ),
  }));
}

const EARLIER_NAME = "Geo Microplanning — New Entry";
export const MICROPLAN_NAME = "Geospatial Microplanning form";
/** A copy downloaded under the form's earlier name is listed under its present one. */
export const microplanName = (name: string): string => (name === EARLIER_NAME ? MICROPLAN_NAME : name);

/** The CDDs an entry carries, by number: as many as were added, or the second and third the earlier form asked about. */
export function cddSlots(answers: Record<string, unknown>): number[] {
  const asked = answers["cdd_count"];
  if (asked !== undefined && asked !== null && asked !== "") {
    const many = Number(asked);
    return Number.isInteger(many) && many > 0 ? Array.from({ length: many }, (_, at) => at + 1) : [];
  }
  const second = answers["cdd_more"] === "yes";
  return [1, ...(second ? [2] : []), ...(second && answers["cdd_more2"] === "yes" ? [3] : [])];
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "");

function accountProblem(value: unknown): string | null {
  const number = text(value);
  if (!number) return null;
  if (!/^[0-9]{10}$/.test(number)) return "Enter exactly 10 digits for a Nigerian account number.";
  if (number === "0000000000") return "An account number cannot contain only zeros.";
  return null;
}

/** What would make the server refuse this entry, in the collector's words, or null when it can be finalized. */
export function microplanProblem(answers: Record<string, unknown>): string | null {
  const flhf = accountProblem(answers["flhf_account_number"]);
  if (flhf) return `FLHF account number: ${flhf}`;
  const settlements = settlementCount(answers);
  if (settlements) return settlementsProblem(answers, settlements);
  return cddsProblem(answers, cddSlots(answers), "", "");
}

function cddsProblem(answers: Record<string, unknown>, slots: number[], prefix: string, where: string): string | null {
  for (const slot of slots) {
    const name = text(answers[`${prefix}cdd${slot}_name`]);
    const others = ["phone", "account_name", "account_number", "bank"].some((field) => text(answers[`${prefix}cdd${slot}_${field}`]));
    const label = `${where}CDD ${slot}`;
    if (!name && others) return `${label}: enter the CDD's name.`;
    const account = accountProblem(answers[`${prefix}cdd${slot}_account_number`]);
    if (account) return `${label} account number: ${account}`;
  }
  return null;
}

/** How many settlements the community is recorded by; 0 when it is recorded as a whole. */
export function settlementCount(answers: Record<string, unknown>): number {
  if (answers["has_settlements"] !== "yes") return 0;
  const many = Number(answers["settlement_count"]);
  return Number.isInteger(many) && many > 0 ? many : 0;
}

/** Each settlement of a community needs a name of its own, and its CDDs the same checks as a community's. */
function settlementsProblem(answers: Record<string, unknown>, many: number): string | null {
  const seen = new Map<string, number>();
  for (let n = 1; n <= many; n++) {
    const name = text(answers[`s${n}_settlement_name`]);
    const label = `Settlement ${n}${name ? ` (${name})` : ""}`;
    if (!name) return `${label}: enter the settlement's name.`;
    const earlier = seen.get(name.toLowerCase());
    if (earlier) return `${label} has the same name as settlement ${earlier}. Each settlement of a community needs its own name.`;
    seen.set(name.toLowerCase(), n);
    if (answers[`s${n}_has_cdd`] !== "yes") continue;
    const cdds = Number(answers[`s${n}_cdd_count`]);
    const slots = Number.isInteger(cdds) && cdds > 0 ? Array.from({ length: cdds }, (_, at) => at + 1) : [];
    const problem = cddsProblem(answers, slots, `s${n}_`, `${label}, `);
    if (problem) return problem;
  }
  return null;
}
