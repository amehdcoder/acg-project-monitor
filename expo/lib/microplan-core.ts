// The Geo Microplanning entry form on the phone, as plain data: how its place choices are filled in from the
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

/** Gives the State, LGA and Ward questions their choices. */
export function withPlaces<Q extends { id: string; options: Option[] }, G extends { questions: Q[] }>(groups: G[], places: Places): G[] {
  const options = placeOptions(places);
  return groups.map((group) => ({
    ...group,
    questions: group.questions.map((question) => (question.id === "state" || question.id === "lga" || question.id === "ward" ? { ...question, options: options[question.id] } : question)),
  }));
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
  const second = answers["cdd_more"] === "yes";
  const slots = [1, ...(second ? [2] : []), ...(second && answers["cdd_more2"] === "yes" ? [3] : [])];
  for (const slot of slots) {
    const name = text(answers[`cdd${slot}_name`]);
    const others = ["phone", "account_name", "account_number", "bank"].some((field) => text(answers[`cdd${slot}_${field}`]));
    const label = slot === 1 ? "CDD" : `CDD ${slot}`;
    if (!name && others) return `${label}: enter the CDD's name.`;
    const account = accountProblem(answers[`cdd${slot}_account_number`]);
    if (account) return `${label} account number: ${account}`;
  }
  return null;
}
