// What a form works out or sets by itself as the person answers, as its web version does: a total from its parts,
// a distance between two GPS points, the answers a new entry starts with, and the answers emptied when the one
// they depended on changes. Pure. Mirrors `initial`, `derive` and `clears` of MobileQuestion in
// src/lib/api-schemas/mobile.ts.
import { answerKey, isEmpty, type FormGroup, type FormQuestion, type KeyBy } from "./logic";
import { evaluateRelevant, type NameToIdMap, type Responses } from "./skipLogic";

const numberOf = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

interface Point {
  lat: number;
  lng: number;
}
const pointOf = (value: unknown): Point | null => {
  const point = value as Partial<Point> | null;
  return point && typeof point === "object" && typeof point.lat === "number" && typeof point.lng === "number" ? { lat: point.lat, lng: point.lng } : null;
};

/** Kilometres between two points over the ground, to one decimal: the web form's own formula. */
export function haversineKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10;
}

// One lookup per form: a question and its section by id.
const indexes = new WeakMap<FormGroup[], Map<string, { question: FormQuestion; group: FormGroup }>>();
function indexOf(groups: FormGroup[]) {
  let index = indexes.get(groups);
  if (!index) {
    index = new Map();
    for (const group of groups) for (const question of group.questions) index.set(question.id, { question, group });
    indexes.set(groups, index);
  }
  return index;
}

/** The answer to a question that shows; one that is hidden counts as not answered, as it is not sent. */
function shownAnswer(groups: FormGroup[], id: string, answers: Responses, map: NameToIdMap, keyBy: KeyBy): unknown {
  const found = indexOf(groups).get(id);
  if (!found) return undefined;
  if (!evaluateRelevant(found.group.relevant, answers, map) || !evaluateRelevant(found.question.relevant, answers, map)) return undefined;
  return answers[answerKey(found.question, keyBy)];
}

/**
 * The value a question is given by the form itself for the answers so far, or null while there is nothing to work
 * out and the person may type it. A sum takes the first of its lists that adds up to more than zero.
 */
export function derivedValue(question: FormQuestion, groups: FormGroup[], answers: Responses, map: NameToIdMap, keyBy: KeyBy): number | null {
  const derive = question.derive;
  if (!derive) return null;
  if (derive.kind === "sum") {
    for (const ids of derive.sums ?? []) {
      const total = ids.reduce((sum, id) => sum + numberOf(shownAnswer(groups, id, answers, map, keyBy)), 0);
      if (total > 0) return total;
    }
    return null;
  }
  if (derive.kind === "distance") {
    const [from, to] = (derive.points ?? []).map((id) => pointOf(shownAnswer(groups, id, answers, map, keyBy)));
    return from && to ? haversineKm(from, to) : null;
  }
  return null;
}

/** Whether a question's answer is the form's own just now, and so not typed. */
export const isDerived = (question: FormQuestion, derived: number | null): boolean => !!question.derive && (derived !== null || question.derive.locked === true);

/**
 * The answers with every worked-out value in place. A value stays as it was once there is nothing left to work it
 * out from, as on the web, unless the question is never typed. The same object comes back when nothing changed.
 */
export function applyDerived(groups: FormGroup[], answers: Responses, map: NameToIdMap, keyBy: KeyBy): Responses {
  let out = answers;
  for (const group of groups) {
    for (const question of group.questions) {
      if (!question.derive) continue;
      const key = answerKey(question, keyBy);
      const value = derivedValue(question, groups, out, map, keyBy);
      if (value !== null) {
        if (numberOf(out[key]) === value && !isEmpty(out[key])) continue;
        if (out === answers) out = { ...answers };
        out[key] = String(value);
      } else if (question.derive.locked && !isEmpty(out[key])) {
        if (out === answers) out = { ...answers };
        delete out[key];
      }
    }
  }
  return out;
}

/** Empties, in place, the answers that depended on the one just changed. */
export function applyClears(question: FormQuestion, groups: FormGroup[], next: Responses, keyBy: KeyBy): void {
  const index = indexOf(groups);
  for (const id of question.clears ?? []) {
    const found = index.get(id);
    if (found) delete next[answerKey(found.question, keyBy)];
  }
}

/** What a new entry starts with, for the questions not answered yet. */
export function initialAnswers(groups: FormGroup[], answers: Responses, keyBy: KeyBy, now: Date = new Date()): Responses {
  const out: Responses = {};
  for (const group of groups) {
    for (const question of group.questions) {
      const key = answerKey(question, keyBy);
      if (typeof question.initial !== "string" || !question.initial || !isEmpty(answers[key])) continue;
      out[key] = question.initial.split("{year}").join(String(now.getFullYear()));
    }
  }
  return out;
}
