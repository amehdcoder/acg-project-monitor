/**
 * Shared Checklist Dashboard feed (State-scoped).
 *
 * Administrators publish their KoboToolbox connection once; every user who has
 * been granted the `integrated-supervisory` page then loads the SAME live data
 * through the `checklist-feed` edge function, filtered server-side to the
 * State(s) their grant allows. The Kobo API token never reaches the browser.
 */
import { prepareKoboRecords } from './prepareKoboRecords';
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { buildDataDictionary, flattenAll, validateDataDictionary } from "./koboSchema";
import { mergeDeltaRows, sortNewestFirst } from "./deltaMerge";
import { reconcileSchema } from "./schemaChanges";
import { loadKoboCacheAsync, saveKoboCache, type KoboCache, type KoboConfig } from "./koboClient";
import { combineFeedCaches } from "./combinedFeed";
import { filterRowsToScope } from "@/lib/isc/stateScope";

export interface ChecklistFeed {
  id: string;
  name: string;
  form_uid: string;
  server_url: string;
  is_active?: boolean | undefined;
  updated_at?: string | undefined;
}

export interface FeedRegistry {
  feeds: ChecklistFeed[];
  scopeStates: string[];
  isAdmin: boolean;
}

/** localStorage key for a scoped feed cache so grantees also render offline. */
export const feedCacheKey = (feedId: string) => `feed:${feedId}`;

async function callFeed(body: Record<string, unknown>): Promise<any> {
  const { data, error } = await supabase.functions.invoke("checklist-feed", { body });
  if (error) {
    let detail = error.message;
    if (error instanceof FunctionsHttpError) {
      try {
        const parsed = JSON.parse(await error.context.text());
        detail = parsed?.error ?? detail;
      } catch { /* keep default */ }
    }
    throw new Error(detail || "Checklist feed request failed");
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data;
}

export async function listChecklistFeeds(): Promise<FeedRegistry> {
  const d = await callFeed({ action: "list" });
  return {
    feeds: (d?.feeds ?? []) as ChecklistFeed[],
    scopeStates: (d?.scopeStates ?? []) as string[],
    isAdmin: !!d?.isAdmin,
  };
}

/** Admin: make the active Kobo connection available to every granted user. */
export async function publishChecklistFeed(name: string, cfg: KoboConfig): Promise<ChecklistFeed> {
  const d = await callFeed({
    action: "publish",
    name,
    form_uid: cfg.formUid,
    server_url: cfg.serverUrl,
    api_token: cfg.apiToken,
  });
  return d.feed as ChecklistFeed;
}

export async function unpublishChecklistFeed(id: string): Promise<void> {
  await callFeed({ action: "unpublish", id });
}

/** Admin: point the form's KoboToolbox REST Service at kobo-webhook (?form_type=checklist)
 *  so submissions reach the dashboard in realtime. */
export async function registerChecklistWebhook(feedId?: string): Promise<{ ok: boolean; endpoint: string; results: unknown[] }> {
  return await callFeed({ action: "register_webhook", ...(feedId ? { feed_id: feedId } : {}) });
}

/** Admin: set the State scope for a user's Checklist Dashboard grant (audited). */
export async function setUserScopeStates(
  userId: string,
  scopeStates: string[],
  pageId = "integrated-supervisory",
): Promise<{ id: string; scope_states: string[] | null }> {
  const d = await callFeed({ action: "set_scope", user_id: userId, page_id: pageId, scope_states: scopeStates });
  return d.grant;
}

export interface FeedAuditEntry {
  id: string;
  actor_email: string | null;
  action: string;
  feed_name: string | null;
  form_uid: string | null;
  target_email: string | null;
  page_id: string | null;
  previous_scope_states: string[] | null;
  new_scope_states: string[] | null;
  created_at: string;
}

/** Admin: read the publish / unpublish / scope-change audit trail. */
export async function listFeedAudit(limit = 200): Promise<FeedAuditEntry[]> {
  const d = await callFeed({ action: "audit", limit });
  return (d?.entries ?? []) as FeedAuditEntry[];
}

export interface ScopedFetchResult {
  cache: KoboCache;
  feed: ChecklistFeed;
  scopeStates: string[];
  total: number;
  /** True when only newly-arrived submissions were downloaded. */
  delta: boolean;
}

const rowKey = (r: any) => String(r?._uuid ?? r?._id ?? r?.["meta/instanceID"] ?? "");

/** Newest `_submission_time` present in a cache — the delta cursor. */
export function latestSubmissionTime(cache: KoboCache | null | undefined): string | null {
  if (!cache?.results?.length) return null;
  let latest: string | null = null;
  for (const r of cache.results as any[]) {
    const t = String(r?._submission_time ?? "");
    if (t && (!latest || t > latest)) latest = t;
  }
  return latest;
}

/**
 * Fetch live, State-scoped submissions and normalise them into a KoboCache.
 *
 * When `prev` is supplied the request is a DELTA sync: only submissions newer
 * than the cache's newest `_submission_time` are pulled from KoboToolbox and
 * merged locally, which is what makes realtime refreshes land in well under a
 * second instead of re-downloading the entire form.
 */
export async function fetchScopedSubmissions(
  feedId?: string | null,
  prev?: KoboCache | null,
  /** Previously held form definition, used to detect question updates even on a full re-download. */
  schemaPrev?: KoboCache | null,
): Promise<ScopedFetchResult> {
  const since = latestSubmissionTime(prev);
  const canDelta = !!since && !!prev?.survey?.length;

  // The server returns data in memory-safe chunks with a `next_start` cursor.
  const d = await callFeed({
    action: "fetch",
    feed_id: feedId ?? undefined,
    since: canDelta ? since : undefined,
    skip_schema: canDelta || undefined,
    // Lets the server check KoboToolbox for question updates even on delta pulls.
    known_version: canDelta && prev?.schemaVersion && !prev.schemaVersion.startsWith("fp_") ? prev.schemaVersion : undefined,
  });
  const raw: any[] = Array.isArray(d?.results) ? [...d.results] : [];
  const next: number | null = typeof d?.next_start === "number" ? d.next_start : null;
  if (next !== null) {
    const total = Math.min(Number(d?.total_available) || 0, 50_000);
    const step = Number(d?.chunk_size) || 2000;
    const starts: number[] = [];
    for (let s = next; s < total; s += step) starts.push(s);
    // Fetch remaining chunks 3 at a time — each server call stays memory-safe.
    for (let i = 0; i < starts.length; i += 3) {
      const pages = await Promise.all(
        starts.slice(i, i + 3).map((start) =>
          callFeed({
            action: "fetch",
            feed_id: d?.feed?.id ?? feedId ?? undefined,
            since: canDelta ? since : undefined,
            skip_schema: true,
            start,
          }),
        ),
      );
      for (const page of pages) if (Array.isArray(page?.results)) for (const r of page.results) raw.push(r);
    }
  }

  const scopeStates = (d?.scope_states ?? []) as string[];
  // Defence-in-depth: the server already filtered, but every payload —
  // including realtime-triggered refetches and cached responses — is re-checked
  // against the caller's granted State(s) before it reaches the dashboard.
  const fresh = filterRowsToScope(raw, scopeStates);
  const isDelta = d?.mode === "delta" && canDelta;

  const survey = Array.isArray(d?.survey) && d.survey.length ? d.survey : (prev?.survey ?? []);
  const choices = Array.isArray(d?.choices) && d.choices.length ? d.choices : (prev?.choices ?? []);
  const schemaArrived = Array.isArray(d?.survey) && d.survey.length > 0;
  const schemaSame = !schemaArrived || (!!prev && JSON.stringify(d.survey) === JSON.stringify(prev.survey));

  // Idle poll with nothing new: hand back the held cache so nothing re-renders or re-saves.
  if (isDelta && fresh.length === 0 && schemaSame && (!d?.schema_version || d.schema_version === prev!.schemaVersion)) {
    return { cache: prev!, feed: d.feed as ChecklistFeed, scopeStates, total: prev!.results.length, delta: true };
  }

  let results: any[];
  let flatResults: Record<string, unknown>[];
  let prepared: Awaited<ReturnType<typeof prepareKoboRecords>> | undefined;
  if (isDelta) {
    ({ results, flatResults } = mergeDeltaRows({
      prevResults: prev!.results ?? [], prevFlat: prev!.flatResults, fresh, survey, reuseFlat: schemaSame,
    }));
  } else {
    results = sortNewestFirst(fresh);
    prepared = await prepareKoboRecords(results, survey);
    flatResults = prepared.flatResults;
  }
  const columns = prepared?.columns ?? buildDataDictionary(flatResults, survey);

  const gotSchema = Array.isArray(d?.survey) && d.survey.length > 0;
  const schema = gotSchema
    ? reconcileSchema(prev ?? schemaPrev ?? null, { survey, choices, version: d?.schema_version ?? null })
    : { schemaVersion: prev?.schemaVersion ?? d?.schema_version ?? null, schemaChange: (prev ?? schemaPrev)?.schemaChange ?? null };
  const checked = gotSchema || !!d?.schema_version;
  const cache: KoboCache = {
    fetchedAt: new Date().toISOString(),
    schemaVersion: schema.schemaVersion,
    schemaChange: schema.schemaChange,
    schemaModifiedAt: d?.schema_modified_at ?? prev?.schemaModifiedAt ?? null,
    schemaCheckedAt: checked ? new Date().toISOString() : (prev?.schemaCheckedAt ?? null),
    formTitle: d?.form_title ?? prev?.formTitle ?? d?.feed?.name ?? null,
    count: results.length,
    results,
    flatResults,
    fields: [],
    columns,
    validation: prepared?.validation ?? validateDataDictionary(columns, []),
    survey,
    choices,
    formUid: d?.feed?.form_uid ?? prev?.formUid,
    formActive: typeof d?.form_active === "boolean" ? d.form_active : (prev?.formActive ?? null),
  };

  const feed = d.feed as ChecklistFeed;
  saveKoboCache(cache, feedCacheKey(feed.id));

  return {
    cache,
    feed,
    scopeStates,
    total: isDelta ? results.length : Number(d?.total ?? results.length),
    delta: isDelta,
  };
}


export interface CombinedFetchResult {
  cache: KoboCache;
  feeds: ChecklistFeed[];
  scopeStates: string[];
  /** True when every form only needed its newly arrived submissions. */
  delta: boolean;
  /** Names of connected forms that could not be read just now; their saved entries, if any, are still shown. */
  failed: string[];
}

/** An archived form takes no new entries, so background pulls look at it again only this often. */
const ARCHIVED_RECHECK_MS = 10 * 60_000;
const lastPulledAt = new Map<string, number>();

/** The saved copy of every connected form joined into one dataset, for painting before the first live pull. */
export async function loadCombinedCache(feeds: ChecklistFeed[]): Promise<KoboCache | null> {
  const saved = await Promise.all(feeds.map((feed) => loadKoboCacheAsync(feedCacheKey(feed.id))));
  return joinFeeds(feeds, saved);
}

/** Forms are listed oldest connection first. The newest one still taking entries leads the question list. */
function joinFeeds(feeds: ChecklistFeed[], caches: (KoboCache | null)[]): KoboCache | null {
  const parts = caches
    .map((cache, at) => ({ cache, at }))
    .filter((part): part is { cache: KoboCache; at: number } => !!part.cache)
    .sort((a, b) => Number(b.cache.formActive !== false) - Number(a.cache.formActive !== false) || b.at - a.at)
    .map((part) => part.cache);
  const identity = feeds[0]?.form_uid;
  return parts.length && identity ? combineFeedCaches(parts, identity) : null;
}

/**
 * Live, scoped submissions from every connected form as one dataset.
 *
 * Each form keeps its own saved copy and delta cursor, so a background refresh asks each active form only for
 * entries newer than those held. A form that cannot be read keeps showing its saved entries.
 */
export async function fetchCombinedSubmissions(feeds: ChecklistFeed[], silent: boolean): Promise<CombinedFetchResult> {
  if (!feeds.length) throw new Error("No Checklist data feed has been published yet.");
  const pulled = await Promise.all(
    feeds.map(async (feed) => {
      const saved = await loadKoboCacheAsync(feedCacheKey(feed.id));
      const restingArchive = silent && saved?.formActive === false && !!saved.survey?.length &&
        Date.now() - (lastPulledAt.get(feed.id) ?? 0) < ARCHIVED_RECHECK_MS;
      if (restingArchive) return { cache: saved, scopeStates: null, delta: true, error: null };
      try {
        const got = await fetchScopedSubmissions(feed.id, silent ? saved : null, saved);
        lastPulledAt.set(feed.id, Date.now());
        return { cache: got.cache, scopeStates: got.scopeStates, delta: got.delta, error: null };
      } catch (error) {
        return { cache: saved, scopeStates: null, delta: true, error: error instanceof Error ? error : new Error("Unable to load the shared Checklist feed.") };
      }
    }),
  );
  const cache = joinFeeds(feeds, pulled.map((part) => part.cache));
  const firstError = pulled.find((part) => part.error)?.error;
  if (!cache) throw firstError ?? new Error("Unable to load the shared Checklist feed.");
  return {
    cache,
    feeds,
    scopeStates: pulled.find((part) => part.scopeStates)?.scopeStates ?? [],
    delta: pulled.every((part) => part.delta),
    failed: feeds.filter((_, at) => pulled[at]?.error).map((feed) => feed.name),
  };
}
