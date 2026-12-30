// A form on one screen: every section and question that shows, with the answer given so far. The same picture is
// kept with a finalized entry, so a sent form can still be opened and read after its form is updated or removed.
import { formatDay } from "../dates";
import { answerKey, isEmpty, isSupported, mustAnswer, plainText, problemWith, referenceMap, visibleGroups, visibleQuestions, type FormGroup, type FormQuestion, type KeyBy } from "./logic";
import type { Responses } from "./skipLogic";

export interface ReviewRow {
  label: string;
  /** The answer as the person reads it; null when the question was left empty. */
  answer: string | null;
}
export interface ReviewSection {
  label: string;
  rows: ReviewRow[];
}
export type Review = ReviewSection[];

export interface OverviewRow extends ReviewRow {
  id: string;
  required: boolean;
  /** What a check for errors would say about this answer. */
  problem: string | null;
}
export interface OverviewSection {
  id: string;
  label: string;
  /** Position among the sections that show, which is the step the form opens it at. */
  index: number;
  rows: OverviewRow[];
  answered: number;
}

const DATE_TYPES = new Set(["date", "datetime", "datetime-local"]);
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

function one(question: FormQuestion | null, value: unknown): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (plain(value)) {
    if (typeof value["lat"] === "number" && typeof value["lng"] === "number") {
      const accuracy = typeof value["accuracy"] === "number" ? ` (within ${Math.round(value["accuracy"])} m)` : "";
      return `${value["lat"].toFixed(5)}, ${value["lng"].toFixed(5)}${accuracy}`;
    }
    if (typeof value["id"] === "string" || typeof value["uri"] === "string") return "Picture attached";
    return "Recorded";
  }
  if (question?.type === "signature") return "Signed";
  const text = String(value);
  const choice = question?.options.find((option) => option.value === text);
  if (choice) return plainText(choice.label) || text;
  if (question && DATE_TYPES.has(question.type)) return `${formatDay(text)}${text.length > 10 ? ` ${text.slice(11, 16)}` : ""}`.trim();
  if (question?.unit && (question.type === "number" || question.type === "range")) return `${text} ${question.unit}`;
  return text;
}

/** One answer in words: a choice by its label, a position as coordinates, a picture as "Picture attached". */
export function answerText(question: FormQuestion | null, value: unknown): string | null {
  if (isEmpty(value)) return null;
  if (question?.type === "acknowledge" && value !== true) return null;
  if (Array.isArray(value)) return value.map((item) => one(question, item)).join(", ");
  return one(question, value);
}

/** Every section and question that shows for the answers so far, in the form's order. Notes ask nothing and are left out. */
export function overviewOf(groups: FormGroup[], answers: Responses, keyBy: KeyBy, now: Date = new Date()): OverviewSection[] {
  const map = referenceMap(groups, keyBy);
  return visibleGroups(groups, answers, map).map((group, index) => {
    const rows = visibleQuestions(group, answers, map)
      .filter((question) => question.type !== "note" && isSupported(question))
      .map((question): OverviewRow => {
        const value = answers[answerKey(question, keyBy)];
        return { id: question.id, label: plainText(question.label) || "Question", required: mustAnswer(question), answer: answerText(question, value), problem: problemWith(question, value, now) };
      });
    return { id: group.id, label: plainText(group.label) || `Section ${index + 1}`, index, rows, answered: rows.filter((row) => row.answer !== null).length };
  });
}

/** How many answers a check for errors would stop on, and the first of them. */
export function errorsIn(sections: OverviewSection[]): { count: number; first: { section: number; question: string } | null } {
  let count = 0;
  let first: { section: number; question: string } | null = null;
  for (const section of sections) {
    for (const row of section.rows) {
      if (!row.problem) continue;
      count++;
      first ??= { section: section.index, question: row.id };
    }
  }
  return { count, first };
}

/** The picture kept with a finalized form. */
export function reviewOf(groups: FormGroup[], answers: Responses, keyBy: KeyBy): Review {
  return overviewOf(groups, answers, keyBy)
    .map((section) => ({ label: section.label, rows: section.rows.map((row) => ({ label: row.label, answer: row.answer })) }))
    .filter((section) => section.rows.length > 0);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;
// Internal references mean nothing to the person reading the entry.
// A signature is a picture, and the ticked statements are named by code: neither reads as an answer.
const HIDDEN = /(^id$|Id$|Ids$|_id$|_ids$|^completedAt$|^signature$|^confirmed$|^signedAt$)/;

function wording(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

/** A record entry (a registration, a service, a follow-up) as rows to read, from exactly what was sent. */
export function reviewFromPayload(payload: Record<string, unknown>): Review {
  const rows: ReviewRow[] = [];
  const add = (key: string, value: unknown) => {
    if (HIDDEN.test(key) || (isEmpty(value) && value !== false)) return;
    if (plain(value) && !(typeof value["lat"] === "number" && typeof value["lng"] === "number")) {
      for (const [inner, innerValue] of Object.entries(value)) add(inner, innerValue);
      return;
    }
    if (Array.isArray(value) && value.some(plain)) {
      rows.push({ label: wording(key), answer: `${value.length} recorded` });
      return;
    }
    if (typeof value === "string" && UUID.test(value)) return;
    const shown = typeof value === "string" && ISO.test(value) ? formatDay(value) : answerText(null, value);
    if (shown) rows.push({ label: wording(key), answer: shown });
  };
  for (const [key, value] of Object.entries(payload)) add(key, value);
  return rows.length ? [{ label: "What was recorded", rows }] : [];
}
