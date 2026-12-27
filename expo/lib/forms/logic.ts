// Pure rules for filling in a form on the phone: which questions show, what is still missing, calculated values.
import { buildNameToIdMap, evaluateRelevant, type NameToIdMap, type Responses } from "./skipLogic";

export interface FormOption {
  label: string;
  value: string;
  parentValue: string | null;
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
}

export interface FormGroup {
  id: string;
  label: string;
  relevant: string | null;
  questions: FormQuestion[];
}

/** Forms key answers by question id; beneficiary records key them by the question's name. */
export type KeyBy = "id" | "name";

export const answerKey = (question: FormQuestion, keyBy: KeyBy): string =>
  keyBy === "name" ? (question.name ?? question.id) : question.id;

/** Question types the phone cannot capture yet. They are shown as unavailable and never block sending. */
const UNSUPPORTED = new Set(["signature", "image", "audio", "video", "barcode", "file"]);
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

/** A cascading choice offers only the options that belong to its parent's current answer. */
export function optionsFor(question: FormQuestion, answers: Responses, keyOfId: (id: string) => string): FormOption[] {
  if (!question.cascadeParentId || !question.options.some((o) => o.parentValue !== null)) return question.options;
  const parent = answers[keyOfId(question.cascadeParentId)];
  if (isEmpty(parent)) return [];
  return question.options.filter((o) => o.parentValue === null || o.parentValue === String(parent));
}

/** What is wrong with one answer, in the person's words, or null when it can be sent. */
export function problemWith(question: FormQuestion, value: unknown): string | null {
  if (SILENT.has(question.type) || !isSupported(question)) return null;
  if (isEmpty(value) || (question.type === "acknowledge" && value !== true)) {
    return question.required ? "This answer is needed" : null;
  }
  if (question.type === "number" || question.type === "range") {
    const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
    if (!Number.isFinite(n)) return "Enter a number";
    if (question.wholeNumber && !Number.isInteger(n)) return "Enter a whole number";
    if (question.min !== null && n < question.min) return `Enter ${question.min} or more`;
    if (question.max !== null && n > question.max) return `Enter ${question.max} or less`;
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
