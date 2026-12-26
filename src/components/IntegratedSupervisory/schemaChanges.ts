/**
 * KoboToolbox form-structure change detection for the Integrated Supervisory
 * Checklist. Compares the previously held survey/choices with the latest
 * definition from KoboToolbox and reports added, removed, relabelled,
 * retyped questions and changed answer options.
 */

export interface SchemaQuestionRef { name: string; path: string; label: string; type: string }
export interface SchemaRelabel extends SchemaQuestionRef { previousLabel: string }
export interface SchemaRetype extends SchemaQuestionRef { previousType: string }
export interface SchemaChoiceChange extends SchemaQuestionRef { added: string[]; removed: string[]; relabelled: string[] }

export interface SchemaChangeReport {
  detectedAt: string;
  fromVersion: string | null;
  toVersion: string | null;
  added: SchemaQuestionRef[];
  removed: SchemaQuestionRef[];
  relabelled: SchemaRelabel[];
  retyped: SchemaRetype[];
  choicesChanged: SchemaChoiceChange[];
  total: number;
}

const STRUCTURAL = /^(begin|end)[ _](group|repeat)$|^(note|start|end|today|deviceid|username|phonenumber|simserial|subscriberid|audit|calculate|hidden)$/i;

const firstLabel = (l: unknown, fallback: string): string => {
  if (Array.isArray(l)) return String(l.find((x) => x != null && String(x).trim()) ?? fallback);
  if (l && typeof l === "object") return String(Object.values(l as Record<string, unknown>)[0] ?? fallback);
  return l == null || String(l).trim() === "" ? fallback : String(l);
};

const listName = (q: any): string | null => {
  if (q?.select_from_list_name) return String(q.select_from_list_name);
  const m = /^select_(?:one|multiple)\s+(\S+)/.exec(String(q?.type ?? ""));
  return m ? m[1]! : null;
};

const baseType = (t: unknown) => String(t ?? "").trim().split(/\s+/)[0]!.toLowerCase();

/** Answerable questions keyed by full path, so same-named questions in different groups stay distinct. */
export function indexQuestions(survey: any[] | null | undefined): Map<string, SchemaQuestionRef & { list: string | null }> {
  const out = new Map<string, SchemaQuestionRef & { list: string | null }>();
  const stack: string[] = [];
  for (const q of survey ?? []) {
    const t = baseType(q?.type);
    const name = String(q?.name ?? q?.$autoname ?? "");
    if (t === "begin_group" || t === "begin_repeat" || t === "begin") { stack.push(name); continue; }
    if (t === "end_group" || t === "end_repeat" || t === "end") { stack.pop(); continue; }
    if (!name || STRUCTURAL.test(t)) continue;
    const path = String(q?.$xpath || [...stack.filter(Boolean), name].join("/"));
    out.set(path, { name, path, label: firstLabel(q?.label, name), type: t, list: listName(q) });
  }
  return out;
}

function indexChoices(choices: any[] | null | undefined): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  for (const c of choices ?? []) {
    const list = String(c?.list_name ?? "");
    if (!list) continue;
    if (!out.has(list)) out.set(list, new Map());
    out.get(list)!.set(String(c?.name ?? ""), firstLabel(c?.label, String(c?.name ?? "")));
  }
  return out;
}

const strip = ({ list: _l, ...q }: SchemaQuestionRef & { list: string | null }): SchemaQuestionRef => q;

export function diffKoboSchema(
  prev: { survey?: any[] | null | undefined; choices?: any[] | null | undefined; version?: string | null | undefined },
  next: { survey?: any[] | null | undefined; choices?: any[] | null | undefined; version?: string | null | undefined },
  now = new Date(),
): SchemaChangeReport {
  const a = indexQuestions(prev.survey);
  const b = indexQuestions(next.survey);
  const ca = indexChoices(prev.choices);
  const cb = indexChoices(next.choices);
  const added: SchemaQuestionRef[] = [];
  const removed: SchemaQuestionRef[] = [];
  const relabelled: SchemaRelabel[] = [];
  const retyped: SchemaRetype[] = [];
  const choicesChanged: SchemaChoiceChange[] = [];

  for (const [path, q] of b) {
    const old = a.get(path);
    if (!old) { added.push(strip(q)); continue; }
    if (old.label.trim() !== q.label.trim()) relabelled.push({ ...strip(q), previousLabel: old.label });
    if (old.type !== q.type) retyped.push({ ...strip(q), previousType: old.type });
    if (q.list || old.list) {
      const oa = (old.list && ca.get(old.list)) || new Map<string, string>();
      const ob = (q.list && cb.get(q.list)) || new Map<string, string>();
      const add = [...ob.keys()].filter((k) => !oa.has(k)).map((k) => ob.get(k)!);
      const rem = [...oa.keys()].filter((k) => !ob.has(k)).map((k) => oa.get(k)!);
      const rel = [...ob.keys()].filter((k) => oa.has(k) && oa.get(k) !== ob.get(k)).map((k) => ob.get(k)!);
      if (add.length || rem.length || rel.length) choicesChanged.push({ ...strip(q), added: add, removed: rem, relabelled: rel });
    }
  }
  for (const [path, q] of a) if (!b.has(path)) removed.push(strip(q));

  return {
    detectedAt: now.toISOString(),
    fromVersion: prev.version ?? null,
    toVersion: next.version ?? null,
    added, removed, relabelled, retyped, choicesChanged,
    total: added.length + removed.length + relabelled.length + retyped.length + choicesChanged.length,
  };
}

/** Cheap fingerprint used when KoboToolbox reports no version id. */
export function schemaFingerprint(survey: any[] | null | undefined, choices: any[] | null | undefined): string {
  const s = JSON.stringify([
    (survey ?? []).map((q: any) => [q?.type, q?.name, q?.$xpath, q?.label, q?.select_from_list_name]),
    (choices ?? []).map((c: any) => [c?.list_name, c?.name, c?.label]),
  ]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `fp_${(h >>> 0).toString(36)}_${s.length}`;
}

/**
 * Decide the cache's schema metadata after a sync: keeps the last change report
 * until a newer one replaces it, and only reports a change when an earlier
 * schema existed (a first download is not an "update").
 */
export function reconcileSchema(
  prev: { survey?: any[] | undefined; choices?: any[] | undefined; schemaVersion?: string | null | undefined; schemaChange?: SchemaChangeReport | null | undefined } | null,
  next: { survey: any[]; choices: any[]; version?: string | null | undefined },
): { schemaVersion: string; schemaChange: SchemaChangeReport | null; changed: boolean } {
  const schemaVersion = next.version || schemaFingerprint(next.survey, next.choices);
  if (!prev?.survey?.length || !next.survey.length) {
    return { schemaVersion, schemaChange: prev?.schemaChange ?? null, changed: false };
  }
  const prevVersion = prev.schemaVersion || schemaFingerprint(prev.survey, prev.choices);
  const sameFp = schemaFingerprint(prev.survey, prev.choices) === schemaFingerprint(next.survey, next.choices);
  if (prevVersion === schemaVersion || sameFp) {
    return { schemaVersion, schemaChange: prev.schemaChange ?? null, changed: false };
  }
  const report = diffKoboSchema(
    { survey: prev.survey, choices: prev.choices, version: prevVersion },
    { survey: next.survey, choices: next.choices, version: schemaVersion },
  );
  if (report.total === 0) return { schemaVersion, schemaChange: prev.schemaChange ?? null, changed: false };
  return { schemaVersion, schemaChange: report, changed: true };
}
