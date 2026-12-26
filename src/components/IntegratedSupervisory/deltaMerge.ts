import { flattenAll } from "./koboSchema";

/** Stable identity for one Kobo submission. */
export const koboRowKey = (r: any) => String(r?._uuid ?? r?._id ?? r?.["meta/instanceID"] ?? "");

const time = (r: any) => {
  const t = Date.parse(r?._submission_time ?? "");
  return Number.isFinite(t) ? t : 0;
};

/**
 * Merge a delta pull into held rows without re-flattening the whole form.
 * Only fresh rows are flattened; held flat rows are reused by row key when the
 * survey is unchanged. Sorting parses each timestamp once (newest first).
 */
export function mergeDeltaRows(opts: {
  prevResults: any[];
  prevFlat: Record<string, unknown>[] | undefined;
  fresh: any[];
  survey: any[];
  reuseFlat: boolean;
}): { results: any[]; flatResults: Record<string, unknown>[] } {
  const { prevResults, prevFlat, fresh, survey } = opts;
  const reuse = opts.reuseFlat && !!prevFlat && prevFlat.length === prevResults.length;
  const rows = new Map<string, { raw: any; flat: Record<string, unknown> | null }>();
  prevResults.forEach((r, i) => rows.set(koboRowKey(r), { raw: r, flat: (reuse ? prevFlat![i] : null)! }));
  for (const r of fresh) rows.set(koboRowKey(r), { raw: r, flat: null }); // edits replace in place
  const list = Array.from(rows.values());
  const missing = list.filter((x) => !x.flat);
  if (missing.length) {
    const flat = flattenAll(missing.map((x) => x.raw), survey);
    missing.forEach((x, i) => { x.flat = flat[i]!; });
  }
  const keyed = list.map((x) => ({ x, t: time(x.raw) }));
  keyed.sort((a, b) => b.t - a.t);
  return { results: keyed.map((k) => k.x.raw), flatResults: keyed.map((k) => k.x.flat!) };
}

/** Sort full downloads newest-first, parsing each timestamp once. */
export function sortNewestFirst<T>(rows: T[]): T[] {
  return rows
    .map((r) => ({ r, t: time(r) }))
    .sort((a, b) => b.t - a.t)
    .map((k) => k.r);
}

/** Run persistence off the interaction path so syncing never blocks taps. */
export function whenIdle(fn: () => void) {
  const ric = (globalThis as any).requestIdleCallback as undefined | ((cb: () => void, o?: any) => void);
  if (ric) ric(fn, { timeout: 4000 });
  else setTimeout(fn, 250);
}
