// The KoboToolbox forms connected on the Integrated Supervisory Checklist page, as the phone app downloads, fills in
// and sends them. The phone draws them the way KoboCollect does, from the form's own rows; what it sends is put into
// the Kobo form as the record KoboCollect itself would send, so the Checklist Dashboard reads it like any other.
// Installed phone builds depend on these shapes: change them additively.
import { z } from "zod/v4";

const PREFIX = "kobo-";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A connected Kobo form is kept on the phone under the id of its connection. */
export const koboFormId = (feedId: string): string => `${PREFIX}${feedId.toLowerCase()}`;
export function koboFeedId(id: string): string | null {
  const feed = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : "";
  return UUID.test(feed) ? feed.toLowerCase() : null;
}

/** One row of the form, in the form's own order. A group or repeat opens with its row and closes with an "end" row. */
export const KoboRow = z.object({
  /** question, meta (filled in by the app), group, repeat or end. */
  kind: z.string(),
  /** The XLSForm type: text, integer, select_one, geopoint, image… */
  type: z.string(),
  name: z.string().nullable(),
  label: z.string().nullable(),
  hint: z.string().nullable(),
  /** The form's own rule for when an answer is needed; "true()" for always. */
  required: z.string().nullable(),
  requiredMessage: z.string().nullable(),
  relevant: z.string().nullable(),
  constraint: z.string().nullable(),
  constraintMessage: z.string().nullable(),
  calculation: z.string().nullable(),
  choiceFilter: z.string().nullable(),
  repeatCount: z.string().nullable(),
  appearance: z.string().nullable(),
  /** The choice list a select question picks from. */
  list: z.string().nullable(),
  /** The answer the form starts with. */
  initial: z.string().nullable(),
  readOnly: z.boolean(),
});
export type KoboRowShape = z.input<typeof KoboRow>;

export const KoboChoice = z.object({
  name: z.string(),
  label: z.string(),
  /** The choice's other columns, which a choice filter reads (the State of an LGA). */
  filter: z.record(z.string(), z.string()).nullable(),
});
export type KoboChoiceShape = z.input<typeof KoboChoice>;

export const KoboFormSummary = z.object({
  id: z.string(),
  name: z.string(),
  /** The name the connection carries on the Checklist page. */
  detail: z.string().nullable(),
  questionCount: z.number(),
  /** False while KoboToolbox is not taking entries for the form (archived or not deployed). */
  fillable: z.boolean(),
  reason: z.string().nullable(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const KoboForm = KoboFormSummary.extend({
  rows: z.array(KoboRow),
  lists: z.record(z.string(), z.array(KoboChoice)),
  /** The form's own rule for naming a filled-in copy. */
  instanceName: z.string().nullable(),
  /** Question types this app cannot draw yet; a form with any is not offered for filling in. */
  unsupported: z.array(z.string()),
});

export const KoboValue = z.object({
  /** Where the answer sits in the form: groups and repeats by name, a repeat with its number, "Visits[2]/water/source". */
  path: z.string().min(1).max(600),
  value: z.string().max(20_000),
});
export type KoboValueShape = z.input<typeof KoboValue>;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : null);

const QUESTION_TYPES = new Set(["text", "integer", "decimal", "select_one", "select_multiple", "geopoint", "image", "note", "acknowledge", "date", "time", "datetime", "calculate", "hidden"]);
const META_TYPES = new Set(["start", "end", "today", "username", "deviceid", "phonenumber", "simserial", "subscriberid", "email", "audit"]);

/** One language's wording of a label that the form keeps per language. */
function worded(value: unknown, language: number): string | null {
  if (Array.isArray(value)) return text(value[language]) ?? value.map(text).find((item) => item !== null) ?? null;
  return text(value);
}

/** Which of the form's languages the phone shows: the form's default, else its first. */
export function koboLanguage(content: unknown): number {
  if (!isObject(content)) return 0;
  const translations = Array.isArray(content["translations"]) ? content["translations"] : [];
  const settings = isObject(content["settings"]) ? content["settings"] : {};
  const wanted = text(settings["default_language"]);
  const at = wanted ? translations.findIndex((item) => item === wanted) : -1;
  return at >= 0 ? at : 0;
}

/** "yes" and "true" always need an answer; any other wording is the form's own rule, passed on as written. */
function requiredRule(value: unknown): string | null {
  if (value === true) return "true()";
  const said = text(value)?.toLowerCase();
  if (!said || said === "false" || said === "no" || said === "false()") return null;
  if (said === "true" || said === "yes" || said === "true()") return "true()";
  return text(value);
}

/** The form's rows as the phone reads them, and the question types among them that it cannot draw. */
export function toKoboRows(content: unknown): { rows: KoboRowShape[]; unsupported: string[] } {
  const survey = isObject(content) && Array.isArray(content["survey"]) ? content["survey"] : [];
  const language = koboLanguage(content);
  const rows: KoboRowShape[] = [];
  const unsupported = new Set<string>();
  for (const item of survey) {
    if (!isObject(item)) continue;
    const written = (text(item["type"]) ?? "").replace(/\s+/g, " ");
    const [first = "", second = "", third] = written.split(" ");
    // XLSForm writes "begin group" and "begin_group", "select_one list" and a separate list column.
    const joined = (first === "begin" || first === "end") && second ? `${first}_${second}` : first;
    const type = joined.toLowerCase();
    const list = text(item["select_from_list_name"]) ?? (type.startsWith("select_") ? (text(second) ?? null) : null);
    void third;
    const name = text(item["name"]) ?? text(item["$autoname"]);
    const kind = type === "begin_group" ? "group" : type === "begin_repeat" ? "repeat" : type === "end_group" || type === "end_repeat" ? "end" : META_TYPES.has(type) ? "meta" : "question";
    if (kind === "question" && !QUESTION_TYPES.has(type)) unsupported.add(type || "unknown");
    if (kind !== "end" && !name) continue;
    rows.push({
      kind,
      type,
      name: kind === "end" ? null : name,
      label: worded(item["label"], language),
      hint: worded(item["hint"], language),
      required: requiredRule(item["required"]),
      requiredMessage: worded(item["required_message"], language),
      relevant: text(item["relevant"]),
      constraint: text(item["constraint"]),
      constraintMessage: worded(item["constraint_message"], language),
      calculation: text(item["calculation"]),
      choiceFilter: text(item["choice_filter"]),
      repeatCount: text(item["repeat_count"]),
      appearance: text(item["appearance"])?.toLowerCase() ?? null,
      list,
      initial: text(item["default"]),
      readOnly: item["read_only"] === true || /^(yes|true|true\(\))$/i.test(text(item["read_only"]) ?? ""),
    });
  }
  return { rows, unsupported: [...unsupported].sort() };
}

const CHOICE_OWN = new Set(["name", "label", "list_name", "order"]);

/** The form's choice lists, each choice with the columns a choice filter may read. */
export function toKoboLists(content: unknown): Record<string, KoboChoiceShape[]> {
  const choices = isObject(content) && Array.isArray(content["choices"]) ? content["choices"] : [];
  const language = koboLanguage(content);
  const lists: Record<string, KoboChoiceShape[]> = {};
  for (const item of choices) {
    if (!isObject(item)) continue;
    const list = text(item["list_name"]);
    const name = text(item["name"]) ?? text(item["$autovalue"]);
    if (!list || !name) continue;
    let filter: Record<string, string> | null = null;
    for (const [key, value] of Object.entries(item)) {
      if (CHOICE_OWN.has(key) || key.startsWith("$") || key.includes("::")) continue;
      const held = text(value);
      if (held !== null) (filter ??= {})[key] = held;
    }
    (lists[list] ??= []).push({ name, label: worded(item["label"], language) ?? name, filter });
  }
  return lists;
}

export const countKoboQuestions = (rows: KoboRowShape[]): number => rows.filter((row) => row.kind === "question" && row.type !== "note" && row.type !== "calculate" && row.type !== "hidden").length;

// ---------- The record KoboToolbox is given ----------

const XML_NAME = /^[A-Za-z_][\w.-]*$/;
const xmlText = (value: string): string =>
  [...value]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || code >= 0x10000;
    })
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

interface Node {
  name: string;
  kind: "field" | "group" | "repeat";
  type: string;
  children: Node[];
}

/** The form as a tree of groups, repeats and questions. */
export function koboTree(rows: KoboRowShape[]): Node[] {
  const root: Node = { name: "", kind: "group", type: "", children: [] };
  const open: Node[] = [root];
  for (const row of rows) {
    const parent = open[open.length - 1] ?? root;
    if (row.kind === "end") {
      if (open.length > 1) open.pop();
      continue;
    }
    if (!row.name || !XML_NAME.test(row.name)) continue;
    const node: Node = { name: row.name, kind: row.kind === "group" ? "group" : row.kind === "repeat" ? "repeat" : "field", type: row.type, children: [] };
    parent.children.push(node);
    if (node.kind !== "field") open.push(node);
  }
  return root.children;
}

/** The most copies of one repeat a single record may carry. */
export const KOBO_REPEAT_MAX = 500;
const PICTURE = /^picture:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export interface KoboRecord {
  xml: string;
  /** The pictures the record names, each sent with it under this file name. */
  files: { photoId: string; name: string }[];
}

/**
 * The answers as the XML record KoboCollect sends: nested under the form's own groups and repeats, in the form's
 * order, with the instance id under meta. An answer that sits nowhere in the form is a problem, never dropped.
 */
export function koboRecord(input: { formUid: string; rows: KoboRowShape[]; values: KoboValueShape[]; instanceId: string; instanceName: string | null }): KoboRecord | { problem: string } {
  if (!XML_NAME.test(input.formUid)) return { problem: "The KoboToolbox form is not set up correctly." };
  const held = new Map<string, string>();
  const copies = new Map<string, number>();
  for (const { path, value } of input.values) {
    if (held.has(path)) return { problem: "An answer was sent twice." };
    held.set(path, value);
    // "Visits[3]/water/source" says the form holds at least three Visits.
    const parts = path.split("/");
    let prefix = "";
    for (const part of parts.slice(0, -1)) {
      const numbered = /^(.+)\[(\d+)\]$/.exec(part);
      if (numbered?.[1]) {
        const at = Number(numbered[2]);
        if (at < 1 || at > KOBO_REPEAT_MAX) return { problem: "This entry holds more repeated sections than one record can carry." };
        const key = `${prefix}${numbered[1]}`;
        copies.set(key, Math.max(copies.get(key) ?? 0, at));
      }
      prefix += `${part}/`;
    }
  }
  const used = new Set<string>();
  const files: KoboRecord["files"] = [];
  const write = (node: Node, prefix: string): string => {
    if (node.kind === "field") {
      const path = `${prefix}${node.name}`;
      const value = held.get(path);
      if (value === undefined) return "";
      used.add(path);
      if (value === "") return "";
      const picture = node.type === "image" ? PICTURE.exec(value) : null;
      if (node.type === "image") {
        if (!picture?.[1]) return "";
        const name = `${picture[1]}.jpg`;
        files.push({ photoId: picture[1], name });
        return `<${node.name}>${name}</${node.name}>`;
      }
      return `<${node.name}>${xmlText(value)}</${node.name}>`;
    }
    if (node.kind === "group") {
      const inner = node.children.map((child) => write(child, `${prefix}${node.name}/`)).join("");
      return inner ? `<${node.name}>${inner}</${node.name}>` : "";
    }
    const count = copies.get(`${prefix}${node.name}`) ?? 0;
    let out = "";
    for (let at = 1; at <= count; at++) {
      const inner = node.children.map((child) => write(child, `${prefix}${node.name}[${at}]/`)).join("");
      // A copy the person added and left empty still counts as one, as it does in KoboCollect.
      out += `<${node.name}>${inner}</${node.name}>`;
    }
    return out;
  };
  const body = koboTree(input.rows)
    .map((node) => write(node, ""))
    .join("");
  if (used.size !== held.size) return { problem: "This entry does not match the form KoboToolbox holds now. Download the form again, then fill it in afresh." };
  if (!body) return { problem: "This entry holds no answers." };
  const meta = `<meta><instanceID>${xmlText(input.instanceId)}</instanceID>${input.instanceName ? `<instanceName>${xmlText(input.instanceName.slice(0, 250))}</instanceName>` : ""}</meta>`;
  return { xml: `<?xml version="1.0" encoding="UTF-8"?><${input.formUid} id="${input.formUid}">${body}${meta}</${input.formUid}>`, files };
}

/** Why KoboToolbox did not take an entry, in the person's words; null when its answer does not say. */
export function koboFormRefusal(status: number, archived: boolean | null): string | null {
  if (status === 402) return "The KoboToolbox account that owns this form has reached its submission limit, so KoboToolbox is not taking new entries for now. The entry is kept here; send it again later.";
  if (status === 401 || status === 403) return "KoboToolbox refused the access saved for this form. An administrator needs to connect it again on the Integrated Supervisory Checklist page.";
  if (archived) return "This form is archived in KoboToolbox, so it is not taking new entries. An administrator needs to redeploy it.";
  if (status === 404) return "KoboToolbox could not find this form. An administrator needs to connect it again on the Integrated Supervisory Checklist page.";
  return null;
}
