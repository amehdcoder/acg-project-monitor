// Which questions ask for a State, an LGA or a Ward, and what each one offers. The lists come from the national
// registry the web app uses, kept on the phone; an LGA offers only those of the State chosen, a Ward only those of
// the LGA chosen. Plain data, so the rules are testable.

/** State → LGA → wards, as saved from the server. */
export type Places = Record<string, Record<string, string[] | undefined> | undefined>;
export type PlaceLevel = "state" | "lga" | "ward";

/** Set on a place question: its level and the questions that hold the State and the LGA it depends on. */
export interface PlaceLink {
  level: PlaceLevel;
  stateId: string | null;
  lgaId: string | null;
}

interface Option {
  label: string;
  value: string;
  parentValue: string | null;
}

interface Asked {
  id: string;
  name: string | null;
  type: string;
  label: string;
  options: Option[];
  cascadeParentId: string | null;
  place?: PlaceLink | undefined;
}

const NAME = /^(?:(?:res|residence|home|current|origin|beneficiary|respondent|client|patient|hh|household|facility|location|loc|geo|admin)_)?(state|lga|ward)(?:_(?:name|of_residence|of_origin|residence|origin))?$/;
const LABEL = /^(?:select |choose |name of )?(?:the |your )?(state|lga|local government area|local government|ward)(?: lga)?(?: name| of residence| of origin)?$/;
const TYPES = new Set(["text", "string", "select_one"]);

/**
 * The level a question asks for, or null. Only a plain answer or a single choice with no list of its own counts:
 * a question that carries its own choices keeps them. Named as the web register names them (state, lga, ward).
 */
export function placeLevel(question: Pick<Asked, "name" | "type" | "label" | "options">): PlaceLevel | null {
  if (!TYPES.has(question.type) || question.options.length > 0) return null;
  const byName = NAME.exec((question.name ?? "").trim().toLowerCase());
  const label = question.label
    .replace(/<[^>]+>/g, " ")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const found = byName?.[1] ?? LABEL.exec(label)?.[1];
  if (!found) return null;
  return found === "state" || found === "ward" ? found : "lga";
}

/**
 * Turns the State, LGA and Ward questions of a form into linked choices. An LGA follows the State asked before it,
 * a Ward the LGA asked before it; a Ward with no LGA question stays a typed answer, since its list cannot be narrowed.
 */
export function linkPlaces<Q extends Asked, G extends { questions: Q[] }>(groups: G[], places: Places | null): G[] {
  if (!places || Object.keys(places).length === 0) return groups;
  let stateId: string | null = null;
  let lgaId: string | null = null;
  let changed = false;
  const linked = groups.map((group) => ({
    ...group,
    questions: group.questions.map((question): Q => {
      const level = placeLevel(question);
      if (!level) return question;
      if (level === "state") {
        stateId = question.id;
        lgaId = null;
        changed = true;
        return { ...question, type: "select_one", place: { level, stateId: null, lgaId: null } };
      }
      if (level === "lga") {
        lgaId = question.id;
        changed = true;
        return { ...question, type: "select_one", cascadeParentId: stateId, place: { level, stateId, lgaId: null } };
      }
      if (!lgaId) return question;
      changed = true;
      return { ...question, type: "select_one", cascadeParentId: lgaId, place: { level, stateId, lgaId } };
    }),
  }));
  return changed ? linked : groups;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const choices = (names: Iterable<string>): Option[] =>
  [...new Set(names)].sort((a, b) => a.localeCompare(b)).map((name) => ({ label: name, value: name, parentValue: null }));

/** The key of the State as the registry spells it, whatever the capitals of the answer. */
function stateKey(places: Places, answer: string): string | null {
  if (!answer) return null;
  if (places[answer]) return answer;
  const lower = answer.toLowerCase();
  return Object.keys(places).find((name) => name.toLowerCase() === lower) ?? null;
}

function lgasOf(places: Places, state: string | null): Record<string, string[] | undefined>[] {
  if (state) return [places[state] ?? {}];
  return Object.values(places).filter((lgas): lgas is Record<string, string[] | undefined> => !!lgas);
}

/**
 * What a place question offers now. `waiting` means the question above it has no answer yet; an empty list without
 * `waiting` means the answer above is not in the registry, and this one is typed instead.
 */
export function placeChoices(places: Places | null, level: PlaceLevel, state: unknown, lga: unknown, asksState = true, asksLga = true): { options: Option[]; waiting: boolean } {
  if (!places) return { options: [], waiting: false };
  if (level === "state") return { options: choices(Object.keys(places)), waiting: false };
  const stateName = stateKey(places, text(state));
  if (level === "lga") {
    if (asksState && !text(state)) return { options: [], waiting: true };
    if (asksState && !stateName) return { options: [], waiting: false };
    return { options: choices(lgasOf(places, stateName).flatMap((lgas) => Object.keys(lgas))), waiting: false };
  }
  const lgaName = text(lga).toLowerCase();
  if (!lgaName) return { options: [], waiting: asksLga };
  const wards = lgasOf(places, stateName).flatMap((lgas) => Object.entries(lgas).flatMap(([name, list]) => (name.toLowerCase() === lgaName ? (list ?? []) : [])));
  return { options: choices(wards), waiting: false };
}
