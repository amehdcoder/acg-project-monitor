// Pure rules for filling in a form on the phone: which questions show, what is still missing, calculated values.
import { buildNameToIdMap, evaluateRelevant, type NameToIdMap, type Responses } from "./skipLogic";
import { placeChoices, type PlaceLink, type Places } from "../places-core";
import type { SectionDesign, Widget } from "./design";

export interface FormOption {
  label: string;
  value: string;
  parentValue: string | null;
  /** The colour of this choice's button once picked, on a form drawn as its web version. */
  tone?: string | null | undefined;
}

export interface FormQuestion {
  id: string;
  name: string | null;
  type: string;
  label: string;
  hint: string | null;
  required: boolean;
  relevant: string | null;
  options: FormOption[];
  cascadeParentId: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  unit: string | null;
  wholeNumber: boolean;
  calculation: string | null;
  defaultToday: boolean;
  // The web form's own checks. Optional: a form saved to the phone before they were sent has none.
  allowFuture?: boolean | undefined;
  minDate?: string | null | undefined;
  maxDate?: string | null | undefined;
  pattern?: string | null | undefined;
  message?: string | null | undefined;
  constraintMessage?: string | null | undefined;
  // How the web form draws the answer. Optional: older saved copies have none.
  appearance?: string | null | undefined;
  columns?: number | null | undefined;
  tone?: string | null | undefined;
  icon?: string | null | undefined;
  widget?: Widget | null | undefined;
  // The web form's own behaviour. Optional: older saved copies have none.
  /** The answer a new entry starts with; "{year}" stands for the current year. */
  initial?: string | null | undefined;
  derive?: Derive | null | undefined;
  /** Answers emptied when this one changes. */
  clears?: string[] | undefined;
  /** For a typed answer with a list to pick from: which list. */
  suggest?: string | null | undefined;
  /** The GPS question a picked suggestion fills in. */
  fills?: string | null | undefined;
  /** Set on this phone for a State, LGA or Ward question: its choices come from the national registry. */
  place?: PlaceLink | undefined;
}

/** A value the form works out itself (lib/forms/derive.ts). Mirrors MobileDerive in src/lib/api-schemas/mobile.ts. */
export interface Derive {
  /** sum or distance; anything else (a newer form) derives nothing. */
  kind: string;
  sums?: string[][] | undefined;
  points?: string[] | undefined;
  note?: string | null | undefined;
  locked?: boolean | undefined;
}

export interface FormGroup {
  id: string;
  label: string;
  relevant: string | null;
  questions: FormQuestion[];
  design?: SectionDesign | null | undefined;
}

/** Forms key answers by question id; beneficiary records key them by the question's name. */
export type KeyBy = "id" | "name";

export const answerKey = (question: FormQuestion, keyBy: KeyBy): string =>
  keyBy === "name" ? (question.name ?? question.id) : question.id;

/** Question types the phone cannot capture yet. They are shown as unavailable and never block sending. */
const UNSUPPORTED = new Set(["audio", "video", "barcode", "file"]);
export const isSupported = (question: FormQuestion): boolean => !UNSUPPORTED.has(question.type);

/** Form text written with simple markup (bold, line breaks) as the plain words the phone shows. */
export function plainText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

/** Types that carry no answer of their own. */
const SILENT = new Set(["note", "calculate"]);

export function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function referenceMap(groups: FormGroup[], keyBy: KeyBy): NameToIdMap {
  const all = groups.flatMap((group) => group.questions);
  if (keyBy === "id") return buildNameToIdMap(all);
  const map: NameToIdMap = {};
  for (const q of all) {
    const key = answerKey(q, "name");
    map[key] = key;
    map[q.id] = key;
  }
  return map;
}

export function visibleGroups(groups: FormGroup[], answers: Responses, map: NameToIdMap): FormGroup[] {
  return groups.filter((group) => evaluateRelevant(group.relevant, answers, map));
}

export function visibleQuestions(group: FormGroup, answers: Responses, map: NameToIdMap): FormQuestion[] {
  return group.questions.filter((q) => q.type !== "calculate" && evaluateRelevant(q.relevant, answers, map));
}

/** What a State, LGA or Ward question offers for the answers given so far. */
export function placeFor(question: FormQuestion, answers: Responses, keyOfId: (id: string) => string, places: Places | null): { options: FormOption[]; waiting: boolean } | null {
  const link = question.place;
  if (!link) return null;
  const state = link.stateId ? answers[keyOfId(link.stateId)] : "";
  const lga = link.lgaId ? answers[keyOfId(link.lgaId)] : "";
  return placeChoices(places, link.level, state, lga, link.stateId !== null, link.lgaId !== null);
}

/** A cascading choice offers only the options that belong to its parent's current answer. */
export function optionsFor(question: FormQuestion, answers: Responses, keyOfId: (id: string) => string, places: Places | null = null): FormOption[] {
  const place = placeFor(question, answers, keyOfId, places);
  if (place) return place.options;
  if (!question.cascadeParentId || !question.options.some((o) => o.parentValue !== null)) return question.options;
  const parent = answers[keyOfId(question.cascadeParentId)];
  if (isEmpty(parent)) return [];
  return question.options.filter((o) => o.parentValue === null || o.parentValue === String(parent));
}

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** A date bound as a day: "today", "yesterday", "tomorrow" or a date. Mirrors the web `resolveDateBound`. */
export function resolveDateBound(token: string | null | undefined, now: Date = new Date()): string | null {
  if (!token) return null;
  const word = token.trim().toLowerCase();
  if (word === "today" || word === "now") return dayOf(now);
  if (word === "yesterday") return dayOf(new Date(now.getTime() - 86400000));
  if (word === "tomorrow") return dayOf(new Date(now.getTime() + 86400000));
  const plain = /^(\d{4}-\d{2}-\d{2})/.exec(token.trim());
  if (plain) return plain[1] ?? null;
  const parsed = new Date(token);
  return Number.isNaN(parsed.getTime()) ? null : dayOf(parsed);
}

const PATTERN_MAX_INPUT = 500;
const PATTERN_MAX_LENGTH = 300;
// Nested repeats such as (a+)+ can take exponential time.
const NESTED_REPEAT = /\([^)]*[+*}][^)]*\)\s*[+*{]/;

/** Tests a form's own format rule safely: null when the rule cannot be run, as the web `safeRegexTest`. */
export function matchesPattern(pattern: string, value: unknown): boolean | null {
  if (!pattern.trim() || pattern.length > PATTERN_MAX_LENGTH || NESTED_REPEAT.test(pattern)) return null;
  const text = String(value ?? "");
  if (text.length > PATTERN_MAX_INPUT) return false;
  try {
    return new RegExp(pattern).test(text);
  } catch {
    return null;
  }
}

/** A GPS question is always asked for when it shows, whatever the form says: the owner wants every entry located. */
export const isGps = (question: Pick<FormQuestion, "type">): boolean => question.type === "geopoint";
/** Whether an answer must be given before the entry can be finalized. */
export const mustAnswer = (question: Pick<FormQuestion, "type" | "required">): boolean => question.required || isGps(question);
export const GPS_NEEDED = "Capture the GPS location";

const DATE_TYPES = new Set(["date", "datetime", "datetime-local"]);

/**
 * What is wrong with one answer, in the web form's own words, or null when it can be sent.
 * Mirrors the web `validateFieldValue` and the form filler's required check; keep them in step.
 */
export function problemWith(question: FormQuestion, value: unknown, now: Date = new Date()): string | null {
  if (SILENT.has(question.type) || !isSupported(question)) return null;
  const label = plainText(question.label) || "This field";
  if (isEmpty(value) || (question.type === "acknowledge" && value !== true)) {
    if (!mustAnswer(question)) return null;
    if (isGps(question)) return question.constraintMessage || GPS_NEEDED;
    return question.constraintMessage || (Array.isArray(value) ? "Please select at least one option" : "This field is required");
  }
  if (question.type === "number" || question.type === "range") {
    const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
    if (!Number.isFinite(n)) return "Enter a number";
    if (question.wholeNumber && !Number.isInteger(n)) return "Enter a whole number";
    // A number cannot be negative unless the form gives it a lowest value below zero.
    if (question.min !== null && n < question.min) return `Value must be at least ${question.min}`;
    if (question.min === null && question.type === "number" && n < 0) return `${label} cannot be negative`;
    if (question.max !== null && n > question.max) return `Value must be at most ${question.max}`;
  }
  if (DATE_TYPES.has(question.type)) {
    const day = String(value).slice(0, 10);
    // No future dates unless the form allows them or sets its own latest day.
    if (!question.allowFuture && !question.maxDate && day > dayOf(now)) return `${label} cannot be in the future`;
    const earliest = resolveDateBound(question.minDate, now);
    const latest = resolveDateBound(question.maxDate, now);
    if (earliest && day < earliest) return question.message || `${label} cannot be in the past`;
    if (latest && day > latest) return question.message || `${label} cannot be in the future`;
  }
  if (question.pattern && matchesPattern(question.pattern, value) === false) {
    return question.constraintMessage || `${label} has an invalid format`;
  }
  return null;
}

export function problemsIn(group: FormGroup, answers: Responses, map: NameToIdMap, keyBy: KeyBy): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const q of visibleQuestions(group, answers, map)) {
    const key = answerKey(q, keyBy);
    const problem = problemWith(q, answers[key]);
    if (problem) problems[key] = problem;
  }
  return problems;
}

// --- Calculated questions: "${a} + ${b} - ${c}" with + - * / and brackets, no code evaluation. ---

function arithmetic(expr: string): number | null {
  let i = 0;
  const peek = () => expr[i];
  const skip = () => {
    while (expr[i] === " ") i++;
  };
  const number = (): number | null => {
    skip();
    if (peek() === "(") {
      i++;
      const inner = sum();
      skip();
      if (peek() !== ")") return null;
      i++;
      return inner;
    }
    if (peek() === "-") {
      i++;
      const next = number();
      return next === null ? null : -next;
    }
    const match = /^\d+(\.\d+)?/.exec(expr.slice(i));
    if (!match) return null;
    i += match[0].length;
    return Number(match[0]);
  };
  const product = (): number | null => {
    let left = number();
    for (;;) {
      skip();
      const op = peek();
      if (left === null || (op !== "*" && op !== "/")) return left;
      i++;
      const right = number();
      if (right === null) return null;
      left = op === "*" ? left * right : right === 0 ? null : left / right;
    }
  };
  function sum(): number | null {
    let left = product();
    for (;;) {
      skip();
      const op = peek();
      if (left === null || (op !== "+" && op !== "-")) return left;
      i++;
      const right = product();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
  }
  const result = sum();
  skip();
  return i === expr.length && result !== null && Number.isFinite(result) ? result : null;
}

/** The value of one calculated question; unanswered references count as 0, as on the web. */
export function calculate(calculation: string, answers: Responses, map: NameToIdMap): number | null {
  const expr = calculation.replace(/\$\{(.+?)\}/g, (_, ref: string) => {
    const key = map[ref];
    const n = key ? parseFloat(String(answers[key] ?? 0)) : 0;
    return Number.isNaN(n) ? "0" : n < 0 ? `(0 - ${-n})` : String(n);
  });
  return /^[\d\s+\-*/.()]+$/.test(expr) ? arithmetic(expr) : null;
}

/** Answers ready to send: hidden questions dropped, calculated ones filled in. */
export function answersToSend(groups: FormGroup[], answers: Responses, keyBy: KeyBy): Responses {
  const map = referenceMap(groups, keyBy);
  const out: Responses = {};
  for (const group of visibleGroups(groups, answers, map)) {
    for (const q of group.questions) {
      if (q.type === "note" || q.type === "calculate" || !evaluateRelevant(q.relevant, answers, map)) continue;
      const key = answerKey(q, keyBy);
      if (isEmpty(answers[key]) && answers[key] !== false) continue;
      // Typed figures are sent as numbers, so totals and charts add them up.
      const figure = q.type === "number" || q.type === "range" ? Number(String(answers[key]).replace(",", ".")) : Number.NaN;
      out[key] = Number.isFinite(figure) ? figure : answers[key];
    }
  }
  for (const group of groups) {
    for (const q of group.questions) {
      if (q.type !== "calculate" || !q.calculation) continue;
      const value = calculate(q.calculation, { ...answers, ...out }, map);
      if (value !== null) out[answerKey(q, keyBy)] = value;
    }
  }
  return out;
}
