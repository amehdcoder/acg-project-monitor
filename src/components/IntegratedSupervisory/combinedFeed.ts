/**
 * One dashboard dataset from several connected KoboToolbox forms.
 *
 * A checklist is often redeployed as a new Kobo form between campaign rounds, leaving the earlier form archived.
 * Each connection keeps its own saved copy and delta cursor; this module only joins them, so entries held from an
 * archived form stay on the dashboard beside the entries still arriving on the active one.
 */
import { koboRowKey } from "./deltaMerge";
import { flattenAll, validateDataDictionary, type KoboColumn } from "./koboSchema";
import type { KoboCache } from "./koboClient";

type Row = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const isStructural = (type: unknown): boolean => /^(begin|end)[ _](group|repeat)$/i.test(text(type).trim());
const questionKey = (row: Row): string => text(row["$xpath"]) || text(row["name"]) || text(row["$autoname"]);
const choiceKey = (row: Row): string => `${text(row["list_name"])}\u0000${String(row["name"] ?? "")}`;
const latest = (values: (string | null | undefined)[]): string | null =>
  values.reduce<string | null>((best, value) => (value && (!best || value > best) ? value : best), null);
const submittedAt = (row: unknown): number => {
  const at = Date.parse(text((row as Row | null)?.["_submission_time"]));
  return Number.isFinite(at) ? at : 0;
};

/**
 * The first form's questions in their own order, then questions only the other forms ask. Group markers of the
 * other forms are left out: every question carries its own full path, and unbalanced markers would shift paths.
 */
export function mergeSurveys(surveys: readonly (readonly Row[] | null | undefined)[]): Row[] {
  const [first, ...rest] = surveys;
  const merged: Row[] = [...(first ?? [])];
  const seen = new Set(merged.map(questionKey).filter(Boolean));
  for (const survey of rest) {
    for (const row of survey ?? []) {
      const key = questionKey(row);
      if (!key || seen.has(key) || isStructural(row["type"])) continue;
      seen.add(key);
      merged.push(row);
    }
  }
  return merged;
}

/** Every answer option any of the forms offers; where two forms label one option differently the first form wins. */
export function mergeChoices(lists: readonly (readonly Row[] | null | undefined)[]): Row[] {
  const merged: Row[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const row of list ?? []) {
      const key = choiceKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
    }
  }
  return merged;
}

/** Joins the data dictionaries already worked out per form, without reading the rows again. */
export function mergeColumns(lists: readonly (readonly KoboColumn[] | null | undefined)[]): KoboColumn[] {
  const merged = new Map<string, KoboColumn>();
  for (const list of lists) {
    for (const column of list ?? []) {
      const held = merged.get(column.key);
      if (!held) {
        merged.set(column.key, { ...column, samples: [...column.samples] });
        continue;
      }
      if (held.type === "text" && column.type !== "text") held.type = column.type;
      for (const sample of column.samples) if (held.samples.length < 3) held.samples.push(sample);
    }
  }
  return [...merged.values()].sort((a, b) => (a.system !== b.system ? (a.system ? 1 : -1) : a.label.localeCompare(b.label)));
}

interface Held {
  parts: readonly KoboCache[];
  identity: string;
  combined: KoboCache;
}
let held: Held | null = null;

/**
 * Joins the saved copies of several forms into the one dataset the dashboard reads, newest entry first.
 *
 * `parts` come with the form whose questions lead first. `identityFormUid` is the form the dashboard has always
 * been keyed by, so saved layouts and settings stay attached. Unchanged parts return the very same object, which
 * keeps an idle poll from re-rendering the dashboard.
 */
export function combineFeedCaches(parts: readonly KoboCache[], identityFormUid: string): KoboCache {
  const first = parts[0];
  if (!first) throw new Error("No Checklist data feed has been published yet.");
  if (held && held.identity === identityFormUid && held.parts.length === parts.length && held.parts.every((part, at) => part === parts[at])) {
    return held.combined;
  }
  // Question and option lists keep their identity while no form changed them, so label lookups are not rebuilt.
  const sameSchema = !!held && held.parts.length === parts.length && held.parts.every((part, at) => part.survey === parts[at]?.survey && part.choices === parts[at]?.choices);
  const survey = sameSchema ? (held!.combined.survey ?? []) : mergeSurveys(parts.map((part) => part.survey));
  const choices = sameSchema ? (held!.combined.choices ?? []) : mergeChoices(parts.map((part) => part.choices));

  const rows = new Map<string, { raw: unknown; flat: Row; at: number }>();
  let unkeyed = 0;
  for (const part of parts) {
    const results = part.results ?? [];
    const flat = part.flatResults?.length === results.length ? part.flatResults : flattenAll(results, part.survey);
    results.forEach((raw, at) => {
      const key = koboRowKey(raw) || `unkeyed:${unkeyed++}`;
      // The same entry cannot sit in two forms; should a connection be listed twice, its first copy is kept.
      if (!rows.has(key)) rows.set(key, { raw, flat: flat[at] ?? {}, at: submittedAt(raw) });
    });
  }
  const ordered = [...rows.values()].sort((a, b) => b.at - a.at);
  const columns = parts.length === 1 ? first.columns : mergeColumns(parts.map((part) => part.columns));

  const combined: KoboCache = {
    fetchedAt: latest(parts.map((part) => part.fetchedAt)) ?? first.fetchedAt,
    formTitle: first.formTitle,
    count: ordered.length,
    results: ordered.map((row) => row.raw),
    flatResults: ordered.map((row) => row.flat),
    fields: [],
    columns,
    validation: validateDataDictionary(columns, []),
    survey,
    choices,
    formUid: identityFormUid,
    schemaVersion: parts.map((part) => part.schemaVersion ?? "").join("+"),
    schemaModifiedAt: latest(parts.map((part) => part.schemaModifiedAt)),
    schemaCheckedAt: latest(parts.map((part) => part.schemaCheckedAt)),
    schemaChange: first.schemaChange ?? null,
    formActive: parts.some((part) => part.formActive !== false),
  };
  held = { parts: [...parts], identity: identityFormUid, combined };
  return combined;
}
