/**
 * The Checklist Dashboard reads every connected Kobo form together: entries held from an archived form stay beside
 * the entries arriving on the active one.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KoboCache } from "../koboClient";

const invoke = vi.fn();
const saved = new Map<string, KoboCache>();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } },
}));
vi.mock("../koboClient", () => ({
  saveKoboCache: (cache: KoboCache, key: string) => { saved.set(key, cache); },
  loadKoboCacheAsync: async (key: string) => saved.get(key) ?? null,
}));

import { fetchCombinedSubmissions, loadCombinedCache, type ChecklistFeed } from "../checklistFeed";
import { combineFeedCaches, mergeChoices, mergeSurveys } from "../combinedFeed";

const OLD: ChecklistFeed = { id: "old", name: "Round 1", form_uid: "aOld", server_url: "https://kf.kobotoolbox.org" };
const NEW: ChecklistFeed = { id: "new", name: "Round 2", form_uid: "aNew", server_url: "https://kf.kobotoolbox.org" };

const q = (name: string, extra: Record<string, unknown> = {}) => ({ name, type: "text", $xpath: `grp/${name}`, label: [name], ...extra });
const OLD_SURVEY = [{ name: "grp", type: "begin_group", $xpath: "grp" }, q("state"), q("only_old"), { type: "end_group" }];
const NEW_SURVEY = [{ name: "grp", type: "begin_group", $xpath: "grp" }, q("state"), q("only_new"), { type: "end_group" }];
const row = (id: number, time: string, extra: Record<string, unknown> = {}) => ({ _id: id, _uuid: `u${id}`, _submission_time: time, "grp/state": "Kano", ...extra });

const store: Record<string, { rows: Record<string, unknown>[]; survey: unknown[]; choices: unknown[]; active: boolean; fail?: boolean }> = {};

/** Stands in for the server feed: one form per request, only newer entries when `since` is sent. */
function serve() {
  invoke.mockImplementation(async (_name: string, { body }: { body: Record<string, unknown> }) => {
    const feed = [OLD, NEW].find((f) => f.id === body["feed_id"])!;
    const form = store[feed.id]!;
    if (form.fail) return { data: { error: "KoboToolbox 401" }, error: null };
    const since = body["since"] as string | undefined;
    const rows = since ? form.rows.filter((r) => String(r["_submission_time"]) > since) : form.rows;
    return {
      data: {
        feed, form_title: feed.name, form_active: form.active, schema_version: `v-${feed.id}`,
        survey: body["skip_schema"] ? [] : form.survey, choices: body["skip_schema"] ? [] : form.choices,
        mode: since ? "delta" : "full", results: rows, total: rows.length, scope_states: [], next_start: null,
      },
      error: null,
    };
  });
}
const pulls = (feedId: string) => invoke.mock.calls.filter((c) => (c[1] as { body: Record<string, unknown> }).body["feed_id"] === feedId).length;

beforeEach(() => {
  invoke.mockReset();
  saved.clear();
  store["old"] = { rows: [row(1, "2026-08-16T08:00:00"), row(2, "2026-09-10T10:00:00", { "grp/only_old": "x" })], survey: OLD_SURVEY, choices: [{ list_name: "m", name: "a", label: ["Ada"] }], active: false };
  store["new"] = { rows: [row(3, "2026-12-15T09:00:00", { "grp/only_new": "y" })], survey: NEW_SURVEY, choices: [{ list_name: "m", name: "b", label: ["Bala"] }], active: true };
  serve();
});

describe("combined Checklist feed", () => {
  it("shows the archived form's entries together with the active form's, newest first", async () => {
    const { cache, failed } = await fetchCombinedSubmissions([OLD, NEW], false);
    expect(failed).toEqual([]);
    expect(cache.count).toBe(3);
    expect(cache.results.map((r) => r._id)).toEqual([3, 2, 1]);
    expect(cache.flatResults.map((r) => r["_id"])).toEqual([3, 2, 1]);
    // Saved layouts stay attached to the form the dashboard was always keyed by.
    expect(cache.formUid).toBe("aOld");
  });

  it("leads with the active form's questions and keeps questions and options only the archived form has", async () => {
    const { cache } = await fetchCombinedSubmissions([OLD, NEW], false);
    const names = (cache.survey ?? []).map((r) => r.name).filter(Boolean);
    expect(names).toEqual(["grp", "state", "only_new", "only_old"]);
    expect((cache.survey ?? []).filter((r) => r.type === "begin_group")).toHaveLength(1);
    expect((cache.choices ?? []).map((c) => c.name).sort()).toEqual(["a", "b"]);
    expect(cache.columns.map((c) => c.key)).toEqual(expect.arrayContaining(["grp.only_old", "grp.only_new"]));
  });

  it("adds a new entry from the active form without losing or re-reading the archived entries", async () => {
    await fetchCombinedSubmissions([OLD, NEW], true);
    const before = await fetchCombinedSubmissions([OLD, NEW], true);
    const oldPulls = pulls("old");
    store["new"]!.rows.push(row(4, "2026-12-29T14:00:00"));
    const after = await fetchCombinedSubmissions([OLD, NEW], true);
    expect(after.cache.results.map((r) => r._id)).toEqual([4, 3, 2, 1]);
    expect(after.delta).toBe(true);
    expect(pulls("old")).toBe(oldPulls); // the archived form is not asked again on every tick
    expect(after.cache).not.toBe(before.cache);
  });

  it("hands back the very same dataset when nothing changed", async () => {
    await fetchCombinedSubmissions([OLD, NEW], true);
    const a = await fetchCombinedSubmissions([OLD, NEW], true);
    const b = await fetchCombinedSubmissions([OLD, NEW], true);
    expect(b.cache).toBe(a.cache);
  });

  it("keeps showing saved entries of a form that cannot be read, and names it", async () => {
    await fetchCombinedSubmissions([OLD, NEW], false);
    store["old"]!.fail = true;
    const { cache, failed } = await fetchCombinedSubmissions([OLD, NEW], false);
    expect(failed).toEqual(["Round 1"]);
    expect(cache.results.map((r) => r._id)).toEqual([3, 2, 1]);
  });

  it("fails only when no form can be shown at all", async () => {
    store["old"]!.fail = true;
    store["new"]!.fail = true;
    await expect(fetchCombinedSubmissions([OLD, NEW], false)).rejects.toThrow("KoboToolbox 401");
    await expect(fetchCombinedSubmissions([], true)).rejects.toThrow(/No Checklist data feed/);
  });

  it("paints from the saved copies of every form before going online", async () => {
    await fetchCombinedSubmissions([OLD, NEW], false);
    invoke.mockReset();
    const cache = await loadCombinedCache([OLD, NEW]);
    expect(cache?.count).toBe(3);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("joining forms", () => {
  it("keeps one copy of an entry and of a question", () => {
    const part = (rows: Record<string, unknown>[]): KoboCache => ({ fetchedAt: "2026-12-30T00:00:00Z", formTitle: "t", count: rows.length, results: rows, flatResults: rows, fields: [], columns: [], survey: NEW_SURVEY, choices: [] });
    const joined = combineFeedCaches([part([row(1, "2026-12-01T00:00:00")]), part([row(1, "2026-12-01T00:00:00"), row(2, "2026-12-02T00:00:00")])], "x");
    expect(joined.results.map((r) => r._id)).toEqual([2, 1]);
    expect(mergeSurveys([NEW_SURVEY, NEW_SURVEY])).toHaveLength(NEW_SURVEY.length);
    expect(mergeChoices([[{ list_name: "m", name: "a", label: ["First"] }], [{ list_name: "m", name: "a", label: ["Second"] }]])).toEqual([{ list_name: "m", name: "a", label: ["First"] }]);
  });
});
