// A KoboToolbox form on the phone, as plain data: which screens it has for the answers so far (one question or one
// field-list group at a time, repeats copy by copy, as KoboCollect pages it), what each answer must satisfy, which
// choices are offered, and the record that is sent. Kept apart from the screen and storage so its rules are testable.
import { isLocalPhoto, type LocalPhoto } from "../photos-core";
import type { Review } from "../forms/overview";

import { evaluate, namesIn, knowsRule, toNumber, toText, truthy, UnknownRule, type RuleContext } from "./xpath";

const PREFIX = "kobo-";
/** A connected Kobo form is kept on the phone under the id the server lists it with. */
export const isKoboId = (id: string): boolean => id.startsWith(PREFIX);
/** Kobo forms belong to no project: they show under every project, in a section of their own. */
export const KOBO_SECTION = "KoboToolbox";

export interface KoboRow {
  kind: string;
  type: string;
  name: string | null;
  label: string | null;
  hint: string | null;
  required: string | null;
  requiredMessage: string | null;
  relevant: string | null;
  constraint: string | null;
  constraintMessage: string | null;
  calculation: string | null;
  choiceFilter: string | null;
  repeatCount: string | null;
  appearance: string | null;
  list: string | null;
  initial: string | null;
  readOnly: boolean;
}
export interface KoboChoice {
  name: string;
  label: string;
  filter: { [name: string]: string | undefined } | null;
}
export interface KoboFormData {
  id: string;
  name: string;
  rows: KoboRow[];
  lists: { [list: string]: KoboChoice[] | undefined };
  instanceName: string | null;
}

export interface Item {
  row: KoboRow;
  name: string;
  kind: "question" | "meta" | "group" | "repeat";
  parent: Item | null;
  children: Item[];
  /** The repeats this sits inside, outermost first. */
  repeats: string[];
  /** Every group and repeat this sits inside: its place in the record. */
  folders: Item[];
}
export interface Model {
  form: KoboFormData;
  items: Item[];
  byName: Map<string, Item>;
  choices: Map<string, KoboChoice[]>;
}
/** Which copy of each enclosing repeat is meant. */
export type Indices = Record<string, number>;
export type Answers = Record<string, unknown>;

/** The most copies of one repeat the phone offers; the server takes more. */
export const MAX_COPIES = 200;

export function buildModel(form: KoboFormData): Model {
  const items: Item[] = [];
  const byName = new Map<string, Item>();
  const open: Item[] = [];
  for (const row of form.rows) {
    if (row.kind === "end") {
      open.pop();
      continue;
    }
    if (!row.name) continue;
    const parent = open[open.length - 1] ?? null;
    const item: Item = {
      row,
      name: row.name,
      kind: row.kind === "group" ? "group" : row.kind === "repeat" ? "repeat" : row.kind === "meta" ? "meta" : "question",
      parent,
      children: [],
      repeats: open.filter((folder) => folder.kind === "repeat").map((folder) => folder.name),
      folders: [...open],
    };
    (parent ? parent.children : items).push(item);
    if (!byName.has(item.name)) byName.set(item.name, item);
    if (item.kind === "group" || item.kind === "repeat") open.push(item);
  }
  return { form, items, byName, choices: new Map() };
}

const scopeOf = (item: Item, indices: Indices): string => item.repeats.map((repeat) => `${repeat}[${indices[repeat] ?? 1}]/`).join("");
/** Where an answer is kept: the copies of the repeats it sits in, then its name. */
export const keyOf = (item: Item, indices: Indices): string => `${scopeOf(item, indices)}${item.name}`;
/** Where the number of copies of a repeat the person added is kept. */
export const countKey = (item: Item, indices: Indices): string => `${scopeOf(item, indices)}#${item.name}`;

export function indicesOfKey(key: string): Indices {
  const out: Indices = {};
  for (const part of key.split("/").slice(0, -1)) {
    const found = /^(.+)\[(\d+)\]$/.exec(part);
    if (found?.[1]) out[found[1]] = Number(found[2]);
  }
  return out;
}

interface Place {
  lat: number;
  lng: number;
  accuracy?: number | null;
  altitude?: number | null;
}
export const isPlace = (value: unknown): value is Place => !!value && typeof value === "object" && typeof (value as Place).lat === "number" && typeof (value as Place).lng === "number";

/** An answer as the text KoboToolbox holds: picked choices spaced apart, a position as "lat lng altitude accuracy". */
export function textOf(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(String).filter(Boolean).join(" ");
  if (isPlace(value)) return `${value.lat} ${value.lng} ${value.altitude ?? 0} ${value.accuracy ?? 0}`;
  if (isLocalPhoto(value)) return `picture:${value.id}`;
  return String(value).trim();
}

function contextFor(model: Model, answers: Answers, indices: Indices, depth: number, now?: Date): RuleContext {
  const last = Object.keys(indices).pop();
  return {
    get: (name) => lookup(model, answers, name, indices, depth + 1, now),
    count: (name) => {
      const item = model.byName.get(name);
      return item && item.kind === "repeat" ? copiesOf(model, answers, item, indices, depth + 1) : 0;
    },
    position: last ? indices[last] : undefined,
    now,
  };
}

/** The answer a rule reads. A question that does not show reads as empty, as it does in KoboCollect. */
function lookup(model: Model, answers: Answers, name: string, indices: Indices, depth: number, now?: Date): string {
  if (depth > 12) return "";
  const item = model.byName.get(name);
  if (!item || item.kind === "group" || item.kind === "repeat") return "";
  if (!shows(model, answers, item, indices, depth, now)) return "";
  if (item.row.type === "calculate" && item.row.calculation) {
    try {
      return toText(evaluate(item.row.calculation, contextFor(model, answers, indices, depth, now)));
    } catch {
      return "";
    }
  }
  return textOf(answers[keyOf(item, indices)]);
}

function holds(rule: string, context: RuleContext, otherwise: boolean): boolean {
  try {
    return truthy(evaluate(rule, context));
  } catch (error) {
    if (error instanceof UnknownRule) return otherwise;
    return otherwise;
  }
}

/** Whether a question, group or repeat shows: its own rule and the rule of everything it sits inside. */
export function shows(model: Model, answers: Answers, item: Item, indices: Indices, depth = 0, now?: Date): boolean {
  for (const part of [...item.folders, item]) {
    if (part.row.relevant && !holds(part.row.relevant, contextFor(model, answers, indices, depth, now), true)) return false;
  }
  return true;
}

/** How many copies a repeat has: the number its rule gives, or the number the person added. */
export function copiesOf(model: Model, answers: Answers, item: Item, indices: Indices, depth = 0): number {
  let count: number;
  if (item.row.repeatCount) {
    try {
      count = toNumber(evaluate(item.row.repeatCount, contextFor(model, answers, indices, depth)));
    } catch {
      count = 0;
    }
  } else count = Number(answers[countKey(item, indices)] ?? 0);
  return Number.isFinite(count) ? Math.max(0, Math.min(MAX_COPIES, Math.trunc(count))) : 0;
}

/** The choices a select question offers now, after its choice filter. */
export function choicesFor(model: Model, answers: Answers, item: Item, indices: Indices): KoboChoice[] {
  const list = (item.row.list ? model.form.lists[item.row.list] : undefined) ?? [];
  const filter = item.row.choiceFilter;
  if (!filter) return list;
  const context = contextFor(model, answers, indices, 0);
  const memo = `${item.name}|${namesIn(filter)
    .map((name) => context.get(name))
    .join("|")}`;
  const kept = model.choices.get(memo);
  if (kept) return kept;
  let offered: KoboChoice[];
  try {
    offered = list.filter((choice) => truthy(evaluate(filter, { ...context, bare: (name) => choice.filter?.[name] ?? (name === "name" ? choice.name : name === "label" ? choice.label : "") })));
  } catch {
    offered = list;
  }
  if (model.choices.size > 400) model.choices.clear();
  model.choices.set(memo, offered);
  return offered;
}

export interface Field {
  item: Item;
  indices: Indices;
  key: string;
}
export type Screen =
  | { kind: "fields"; key: string; crumbs: string[]; fields: Field[] }
  | { kind: "add"; key: string; crumbs: string[]; repeat: Item; indices: Indices; label: string; count: number }
  | { kind: "end"; key: string };

const SILENT = new Set(["calculate", "hidden"]);
const isFieldList = (item: Item): boolean => /(^|\s)field-list(\s|$)/.test(item.row.appearance ?? "");

/** The screens of the form for the answers so far, in order, ending with the screen that saves it. */
export function screensOf(model: Model, answers: Answers): Screen[] {
  const out: Screen[] = [];
  const own = (item: Item, indices: Indices): boolean => !item.row.relevant || holds(item.row.relevant, contextFor(model, answers, indices, 0), true);
  const walk = (items: Item[], indices: Indices, crumbs: string[], page: Field[] | null) => {
    for (const item of items) {
      if (item.kind === "meta" || !own(item, indices)) continue;
      if (item.kind === "question") {
        if (SILENT.has(item.row.type)) continue;
        const field = { item, indices, key: keyOf(item, indices) };
        if (page) page.push(field);
        else out.push({ kind: "fields", key: field.key, crumbs, fields: [field] });
        continue;
      }
      const label = plainLabel(model, answers, item.row.label, indices) || item.name;
      if (item.kind === "group") {
        const path = [...crumbs, label];
        if (page) walk(item.children, indices, path, page);
        else if (isFieldList(item)) {
          const fields: Field[] = [];
          walk(item.children, indices, path, fields);
          if (fields.length) out.push({ kind: "fields", key: `${scopeOf(item, indices)}${item.name}`, crumbs: path, fields });
        } else walk(item.children, indices, path, null);
        continue;
      }
      const count = copiesOf(model, answers, item, indices);
      for (let at = 1; at <= count; at++) {
        const inside = { ...indices, [item.name]: at };
        const path = [...crumbs, `${label} > ${at}`];
        if (isFieldList(item)) {
          const fields: Field[] = [];
          walk(item.children, inside, path, fields);
          if (fields.length) out.push({ kind: "fields", key: `${scopeOf(item, indices)}${item.name}[${at}]`, crumbs: path, fields });
        } else walk(item.children, inside, path, null);
      }
      // A repeat without a set number asks, after each copy, whether there is another.
      if (!item.row.repeatCount && count < MAX_COPIES) out.push({ kind: "add", key: `${scopeOf(item, indices)}+${item.name}`, crumbs, repeat: item, indices, label, count });
    }
  };
  walk(model.items, {}, [], null);
  out.push({ kind: "end", key: "end" });
  return out;
}

export const REQUIRED = "Sorry, this response is required!";
export const INVALID = "Sorry, this response is invalid.";
export const GPS_NEEDED = "Capture the GPS location";

/** Whether a question must be answered. Every GPS question that shows must be, on the phone. */
export function mustAnswer(model: Model, answers: Answers, field: Field): boolean {
  const { row } = field.item;
  if (row.type === "note" || row.readOnly) return false;
  if (row.type === "geopoint") return true;
  return !!row.required && holds(row.required, contextFor(model, answers, field.indices, 0), false);
}

/** What is wrong with one answer, in the form's own words where it gives them; null when nothing is. */
export function problemOf(model: Model, answers: Answers, field: Field, now?: Date): string | null {
  const { row } = field.item;
  if (row.type === "note") return null;
  const value = textOf(answers[field.key]);
  if (!value) {
    if (!mustAnswer(model, answers, field)) return null;
    return row.requiredMessage ?? (row.type === "geopoint" ? GPS_NEEDED : REQUIRED);
  }
  if (row.type === "integer" && !/^-?\d+$/.test(value)) return "Enter a whole number";
  if (row.type === "decimal" && !Number.isFinite(Number(value))) return "Enter a number";
  if (row.constraint && !holds(row.constraint, { ...contextFor(model, answers, field.indices, 0, now), self: value }, true)) return row.constraintMessage ?? INVALID;
  return null;
}

/** Every answer that still has something wrong, with the screen it is on. */
export function problemsIn(model: Model, answers: Answers, screens: Screen[] = screensOf(model, answers)): { screen: number; key: string; problem: string }[] {
  const out: { screen: number; key: string; problem: string }[] = [];
  screens.forEach((screen, index) => {
    if (screen.kind !== "fields") return;
    for (const field of screen.fields) {
      const problem = problemOf(model, answers, field);
      if (problem) out.push({ screen: index, key: field.key, problem });
    }
  });
  return out;
}

export interface Styled {
  text: string;
  color: string | null;
  italic: boolean;
  bold: boolean;
}

const COLOR = /color\s*:\s*([#\w(),.\s%-]+?)\s*(;|"|'|$)/i;

/** A label as KoboCollect draws it: the form's own colour and slant, the tags themselves gone. */
export function styled(text: string): Styled {
  const color = /<(span|font|p|div)[^>]*style\s*=[^>]*>/i.test(text) ? (COLOR.exec(text)?.[1]?.trim() ?? null) : (/<font[^>]*color\s*=\s*["']?([#\w]+)/i.exec(text)?.[1] ?? null);
  const italic = /font-style\s*:\s*italic|<(i|em)\b/i.test(text);
  const bold = /font-weight\s*:\s*bold|<(b|strong)\b/i.test(text) || /\*\*[^*]+\*\*/.test(text);
  const plain = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")
    .replace(/[ \t]+/g, " ")
    .trim();
  return { text: plain, color, italic, bold };
}

/** An answer as the person reads it: the label of a picked choice, a position in plain numbers. */
export function shown(model: Model, item: Item, value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (isLocalPhoto(value)) return "Picture attached";
  if (isPlace(value)) return `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}${typeof value.accuracy === "number" ? ` (within ${Math.round(value.accuracy)} m)` : ""}`;
  if (item.row.type === "select_one" || item.row.type === "select_multiple") {
    const list = (item.row.list ? model.form.lists[item.row.list] : undefined) ?? [];
    const names = Array.isArray(value) ? value.map(String) : [String(value)];
    const labels = names.filter(Boolean).map((name) => list.find((choice) => choice.name === name)?.label ?? name);
    return labels.length ? labels.join(", ") : null;
  }
  if (item.row.type === "acknowledge") return "OK";
  const text = textOf(value);
  return text || null;
}

/** A label with the answers it names put in, as the form asks ("Hello ${name}"). */
export function fillLabel(model: Model, answers: Answers, label: string | null, indices: Indices): string {
  if (!label) return "";
  return label.replace(/\$\{([^}]+)\}/g, (_, raw: string) => {
    const item = model.byName.get(raw.trim());
    if (!item) return "";
    if (item.row.type === "calculate") return lookup(model, answers, item.name, indices, 0);
    return shown(model, item, answers[keyOf(item, indices)]) ?? "";
  });
}

export const plainLabel = (model: Model, answers: Answers, label: string | null, indices: Indices): string => styled(fillLabel(model, answers, label, indices)).text;

/** The name the form's own rule gives this filled-in copy; null when it has none or it comes out empty. */
export function instanceName(model: Model, answers: Answers): string | null {
  if (!model.form.instanceName) return null;
  try {
    const name = toText(evaluate(model.form.instanceName, contextFor(model, answers, {}, 0))).trim();
    return name.replace(/^[-\s]+|[-\s]+$/g, "") ? name : null;
  } catch {
    return null;
  }
}

export interface KoboValue {
  path: string;
  value: string;
}

/**
 * The record as it is sent: every answer that shows, under the groups and repeats it sits in. Pictures are named
 * by their own ids and listed, so each can be stored before the record.
 */
export function valuesOf(model: Model, answers: Answers, stamps: { start: string; end: string; today: string }): { values: KoboValue[]; photos: LocalPhoto[] } {
  const values: KoboValue[] = [];
  const photos: LocalPhoto[] = [];
  const own = (item: Item, indices: Indices): boolean => !item.row.relevant || holds(item.row.relevant, contextFor(model, answers, indices, 0), true);
  const walk = (items: Item[], indices: Indices, prefix: string) => {
    for (const item of items) {
      if (item.kind === "meta") {
        const stamp = item.row.type === "start" ? stamps.start : item.row.type === "end" ? stamps.end : item.row.type === "today" ? stamps.today : "";
        if (stamp) values.push({ path: `${prefix}${item.name}`, value: stamp });
        continue;
      }
      if (!own(item, indices)) continue;
      if (item.kind === "group") walk(item.children, indices, `${prefix}${item.name}/`);
      else if (item.kind === "repeat") {
        const count = copiesOf(model, answers, item, indices);
        for (let at = 1; at <= count; at++) walk(item.children, { ...indices, [item.name]: at }, `${prefix}${item.name}[${at}]/`);
      } else if (item.row.type !== "note") {
        const held = answers[keyOf(item, indices)];
        const value = item.row.type === "calculate" ? lookup(model, answers, item.name, indices, 0) : textOf(held);
        if (!value) continue;
        if (isLocalPhoto(held)) photos.push(held);
        values.push({ path: `${prefix}${item.name}`, value });
      }
    }
  };
  walk(model.items, {}, "");
  return { values, photos };
}

/** The filled-in form as rows to read, screen by screen: what a sent entry still shows. */
export function reviewOf(model: Model, answers: Answers): Review {
  const review: Review = [];
  for (const screen of screensOf(model, answers)) {
    if (screen.kind !== "fields") continue;
    const rows = screen.fields
      .filter((field) => field.item.row.type !== "note")
      .map((field) => ({ label: plainLabel(model, answers, field.item.row.label, field.indices) || field.item.name, answer: shown(model, field.item, answers[field.key]) }));
    if (!rows.length) continue;
    const label = screen.crumbs.join(" > ") || model.form.name;
    const last = review[review.length - 1];
    if (last && last.label === label) last.rows.push(...rows);
    else review.push({ label, rows });
  }
  return review;
}

/** Adds one more copy of a repeat. */
export function addCopy(answers: Answers, repeat: Item, indices: Indices): Answers {
  const key = countKey(repeat, indices);
  return { ...answers, [key]: Math.min(MAX_COPIES, Number(answers[key] ?? 0) + 1) };
}

/** Takes one copy of a repeat out, with its answers; the copies after it move up one. */
export function removeCopy(answers: Answers, repeat: Item, indices: Indices, at: number): Answers {
  const base = `${scopeOf(repeat, indices)}${repeat.name}[`;
  const out: Answers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (!key.startsWith(base)) {
      out[key] = value;
      continue;
    }
    const close = key.indexOf("]", base.length);
    const copy = Number(key.slice(base.length, close));
    if (copy === at) continue;
    out[copy > at ? `${base}${copy - 1}${key.slice(close)}` : key] = value;
  }
  const key = countKey(repeat, indices);
  out[key] = Math.max(0, Number(answers[key] ?? 0) - 1);
  return out;
}

/**
 * After an answer changes, a choice that its list no longer offers is cleared (an LGA of the State picked before),
 * and so on down the chain.
 */
export function pruneChoices(model: Model, answers: Answers, changed: string): Answers {
  let out = answers;
  const queue = [changed];
  const seen = new Set<string>();
  while (queue.length) {
    const name = queue.shift() as string;
    if (seen.has(name)) continue;
    seen.add(name);
    for (const item of model.byName.values()) {
      if (!item.row.choiceFilter || !namesIn(item.row.choiceFilter).includes(name)) continue;
      for (const key of Object.keys(out)) {
        if (key !== item.name && !key.endsWith(`/${item.name}`)) continue;
        const picked = Array.isArray(out[key]) ? (out[key] as unknown[]).map(String) : textOf(out[key]) ? [textOf(out[key])] : [];
        if (!picked.length) continue;
        const offered = new Set(choicesFor(model, out, item, indicesOfKey(key)).map((choice) => choice.name));
        if (picked.every((value) => offered.has(value))) continue;
        out = { ...out };
        delete out[key];
        queue.push(item.name);
      }
    }
  }
  return out;
}

/** The rules of the form this app cannot work out; their questions always show and their answers are not checked. */
export function unknownRules(form: KoboFormData): string[] {
  const rules = new Set<string>();
  for (const row of form.rows) for (const rule of [row.relevant, row.constraint, row.calculation, row.choiceFilter, row.repeatCount, row.required]) if (rule && !knowsRule(rule)) rules.add(rule);
  if (form.instanceName && !knowsRule(form.instanceName)) rules.add(form.instanceName);
  return [...rules];
}

/** The answers a new copy of the form starts with: the form's own defaults. */
export function initialAnswers(model: Model): Answers {
  const out: Answers = {};
  for (const item of model.byName.values()) {
    if (item.kind !== "question" || !item.row.initial || item.repeats.length) continue;
    out[item.name] = item.row.type === "select_multiple" ? item.row.initial.split(/\s+/).filter(Boolean) : item.row.initial;
  }
  return out;
}
