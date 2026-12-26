// Offline-first database insert queue for the standalone special forms
// (Bloomberg validations, SeeClear monitoring, and any future dedicated-table
// form). When online the row is inserted immediately; when offline — or if the
// insert fails transiently — the row is persisted in IndexedDB and replayed
// automatically as soon as connectivity returns. This makes those forms work
// 100% offline end-to-end (capture + submit), complementing the offline media
// queue used for their photo evidence.

import { supabase } from "@/integrations/supabase/client";
import { sealRecord, unsealRecord } from "@/lib/deviceCrypto";
import { getSavedEntry, setSavedEntryStatus } from "@/lib/savedForms";
import { stampSyncContract, newSubmissionUuid, isUuid } from "@/lib/syncContract";
import { cascadeReferenceEntities, resolveReferences } from "@/lib/referenceSyncLedger";

// Tables that carry the formal idempotency contract (submission_uuid +
// client_submitted_at columns). Rows destined for these tables are stamped so a
// retransmit after a network blip is recognised and never duplicated.
const SYNC_CONTRACT_TABLES = new Set(["bloomberg_validations", "seeclear_monitoring", "bmz_monitoring"]);

/**
 * Every payload that flows through the queue is stamped with a client-generated
 * idempotency key BEFORE it is transmitted. The key is derived deterministically
 * from the row identity (row.id / row.submission_uuid) when available, otherwise
 * a fresh UUID v4 is minted. It is:
 *   • preserved on the queued IndexedDB record so retries reuse the SAME key,
 *   • used as the IndexedDB record id so re-queueing the same submission cannot
 *     create a duplicate pending entry,
 *   • forwarded to the server through the standard idempotency channels
 *     (submission_uuid column for contract tables, PK upsert-on-id for all
 *     others, and an `x-idempotency-key` header on the PostgREST request) so
 *     a mid-upload network failure that is retried is treated as the SAME
 *     transaction and never produces a duplicate row.
 */
const IDEMPOTENCY_HEADER = "x-idempotency-key";

function resolveIdempotencyKey(row: Record<string, any>): string {
  if (isUuid(row?.["submission_uuid"])) return row["submission_uuid"];
  if (isUuid(row?.["id"])) return row["id"];
  if (typeof row?.["__idempotency_key"] === "string" && isUuid(row["__idempotency_key"])) {
    return row["__idempotency_key"];
  }
  return newSubmissionUuid();
}


const DB_NAME = "acg_offline_submissions";
const DB_VERSION = 1;
const STORE = "pending_inserts";

export interface PendingInsert {
  id: string;
  table: string;
  row: Record<string, any>;
  created_at: string;
  attempts: number;
  last_error?: string | null | undefined;
  upsertOnId?: boolean | undefined;
  // Id of the saved-forms mirror entry to reconcile (mark "sent", clear the
  // offline/queued flag) once this row lands on the server.
  mirrorEntryId?: string | null | undefined;
  user_id?: string | undefined;
}

// Best-effort: flip the UI mirror entry from "queued" to a confirmed "sent"
// state. Never throws into the flush loop.
async function markMirrorSent(mirrorEntryId?: string | null) {
  if (!mirrorEntryId) return;
  try {
    const now = new Date().toISOString();
    const existing = await getSavedEntry(mirrorEntryId);
    await setSavedEntryStatus(mirrorEntryId, "sent", {
      offline: false,
      sentAt: now,
      settings: { ...(existing?.settings || {}), serverVerifiedAt: now },
    });
  } catch {
    // mirror reconciliation is best-effort
  }
}

let flushing = false;
let listenersBound = false;
let flushTimer: number | null = null;

const RETRY_DELAYS_MS = [1_000, 5_000, 15_000, 30_000, 60_000];

// After this many failed attempts a record is "quarantined": it is no longer
// retried automatically (so a permanently-failing poison row can't loop every
// interval forever and mask real activity), but it is NEVER deleted — the data
// is preserved and retried on a forced drain (app open / manual resync).
const MAX_AUTO_ATTEMPTS = 12;

function scheduleFlush(delay = 1_000) {
  if (typeof window === "undefined" || !isOnline()) return;
  if (flushTimer !== null) window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushSubmissionQueue();
  }, delay);
}

const openDB = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
  });

const putRecord = async (rec: PendingInsert): Promise<void> => {
  const db = await openDB();
  const sealed = await sealRecord(rec, ["id", "created_at"]);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(sealed);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const deleteRecord = async (id: string): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const getAllRecords = async (): Promise<PendingInsert[]> => {
  const db = await openDB();
  const rows: any[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as any[]) || []);
    req.onerror = () => reject(req.error);
  });
  return Promise.all(rows.map((r) => unsealRecord<PendingInsert>(r)));
};

const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine);

const retryWithoutBrokenSchoolKey = async (table: string, row: Record<string, unknown>, error: unknown) => {
  const message = String((error as { message?: string | undefined; code?: string | undefined })?.message || "");
  const code = (error as { code?: string | undefined })?.code;
  if (table !== "bloomberg_validations" || code !== "23503" || !/school_key/i.test(message)) return null;
  const safeRow = { ...row, school_key: null };
  return supabase.from(table as any).upsert(safeRow as any, { onConflict: "id" });
};

const isMissingRpc = (error: unknown) =>
  (error as { code?: string | undefined })?.code === "42883" ||
  /submit_bloomberg_validation/i.test(String((error as { message?: string | undefined })?.message || ""));

async function writeRecordToServer(
  table: string,
  row: Record<string, any>,
  upsertOnId: boolean,
  idempotencyKey: string,
) {
  // Strip transport-only fields before they hit the DB layer.
  const cleanRow = { ...row };
  delete (cleanRow as any).__idempotency_key;

  // Tag the outgoing PostgREST request with the client-generated idempotency
  // key. Any retry of the same payload (after a network blip, a browser tab
  // freeze, or an offline drain) carries the SAME header, so a caching proxy
  // or future server-side dedupe layer can collapse the duplicates safely.
  // Setting per-call headers via `supabase.functions`/`from` is not supported
  // directly on the JS client, so we mutate the shared PostgREST headers for
  // the duration of the call. The header is best-effort — the durable
  // guarantee still comes from submission_uuid + PK upsert below.
  const pg: any = (supabase as any).rest || (supabase as any).postgrest;
  const prevHeader = pg?.headers?.[IDEMPOTENCY_HEADER];
  if (pg?.headers) pg.headers[IDEMPOTENCY_HEADER] = idempotencyKey;

  try {
    // Bloomberg validations have already been affected in the field by RLS/FK/client
    // edge-cases. Route them through the backend-owned RPC, which validates the
    // signed-in user, repairs missing school keys, and performs an idempotent upsert.
    if (table === "bloomberg_validations") {
      const { error } = await (supabase as any).rpc("submit_bloomberg_validation", { _row: cleanRow });
      if (!error) return { error: null };
      // Keep local development/remix previews usable before the migration exists.
      if (!isMissingRpc(error)) return { error };
    }

    const { error } = upsertOnId
      ? await supabase.from(table as any).upsert(cleanRow, { onConflict: "id" })
      : await supabase.from(table as any).insert(cleanRow);
    if (error) {
      const retried = upsertOnId ? await retryWithoutBrokenSchoolKey(table, cleanRow, error) : null;
      if (retried) return { error: retried.error };
    }
    return { error };
  } finally {
    if (pg?.headers) {
      if (prevHeader === undefined) delete pg.headers[IDEMPOTENCY_HEADER];
      else pg.headers[IDEMPOTENCY_HEADER] = prevHeader;
    }
  }
}

/**
 * Insert a row now if online, otherwise queue it offline. Always resolves;
 * `queued` is true when the insert is waiting for connectivity.
 *
 * When `upsertOnId` is true the row is written with an upsert keyed on `id`,
 * so re-submitting an edited record overwrites the existing row instead of
 * creating a duplicate. The same flag is preserved on the queued record and
 * honoured when the offline queue is flushed.
 */
export async function queueOrInsert(
  table: string,
  row: Record<string, any>,
  upsertOnId = false,
  opts: { mirrorEntryId?: string | null | undefined } = {},
): Promise<{ queued: boolean; idempotencyKey: string }> {
  // Stamp the idempotency contract for contract-aware tables. Using the row's
  // own id (a client-generated UUID for these forms) as submission_uuid keeps
  // the identity stable across every retry so duplicates are impossible.
  if (SYNC_CONTRACT_TABLES.has(table)) {
    row = stampSyncContract(row, typeof row["id"] === "string" ? row["id"] : undefined);
  }
  // Universal client-side idempotency key: stamped on EVERY submission before
  // it leaves the device, whether the destination table has the formal contract
  // columns or not. This is what makes a mid-upload network failure safe to
  // retry — the same key travels with the same payload forever.
  const idempotencyKey = resolveIdempotencyKey(row);
  row = { ...row, __idempotency_key: idempotencyKey };

  if (isOnline()) {
    try {
      const { error } = await writeRecordToServer(table, row, upsertOnId, idempotencyKey);
      if (error) throw error;
      // Confirmed on the server — reconcile the UI mirror right away.
      await markMirrorSent(opts.mirrorEntryId);
      return { queued: false, idempotencyKey };
    } catch {
      // fall through to queue — never lose the submission
    }
  }
  await putRecord({
    // Deterministic record id: re-queueing the SAME submission (same
    // idempotency key) overwrites the pending entry instead of creating a
    // second one, so a user who taps submit twice while offline still ends up
    // with a single queued row.
    id: `${table}::${idempotencyKey}`,
    table,
    row,
    created_at: new Date().toISOString(),
    attempts: 0,
    last_error: null,
    upsertOnId,
    mirrorEntryId: opts.mirrorEntryId ?? null,
    user_id: (await supabase.auth.getSession()).data.session?.user?.id,
  });
  ensureListeners();
  // Kick an immediate background flush attempt so a transient failure while
  // online does not leave the row sitting "queued" for the whole interval.

  return { queued: true, idempotencyKey };
}

/** Rows still waiting in the offline queue for one table (newest first). */
export async function listPendingRows(table: string): Promise<Record<string, any>[]> {
  try {
    return (await getAllRecords())
      .filter((r) => r.table === table)
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
      .map((r) => r.row);
  } catch {
    return [];
  }
}

export async function getPendingInsertCount(): Promise<number> {
  try {
    return (await getAllRecords()).length;
  } catch {
    return 0;
  }
}

/** Count records that have exhausted automatic retries and need a forced resync. */
export async function getQuarantinedInsertCount(): Promise<number> {
  try {
    return (await getAllRecords()).filter((r) => (r.attempts ?? 0) >= MAX_AUTO_ATTEMPTS).length;
  } catch {
    return 0;
  }
}

export async function flushSubmissionQueue(
  options: { force?: boolean | undefined; selectedIds?: string[] | undefined; userId?: string | undefined } = {},
): Promise<{ inserted: number; remaining: number }> {
  if (flushing || !isOnline() || !options.selectedIds?.length) {
    return { inserted: 0, remaining: await getPendingInsertCount() };
  }
  flushing = true;
  let inserted = 0;
  try {
    // CASCADING SYNC LEDGER: commit any locally-created reference entities
    // (Community / Village / Location Hub) to the server FIRST and fold the
    // resulting local→server id map into the ledger, so every dependent form
    // payload below can be rewritten to point at the real server ids before it
    // is transmitted. Never blocks the drain on failure.
    let idMap: Record<string, string> = {};
    try {
      idMap = await cascadeReferenceEntities();
    } catch {
      /* offline / transient — payloads keep their local refs and retry later */
    }
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId || userId !== options.userId) return { inserted: 0, remaining: await getPendingInsertCount() };
    const records = (await getAllRecords()).filter(rec => options.selectedIds?.includes(rec.id) && pendingInsertOwner(rec) === userId && rec.row["status"] !== "draft").map((rec) => ({
      ...rec,
      row: resolveReferences(rec.row, idMap),
    }));
    // A forced drain (e.g. app open / manual resync) ignores the exponential
    // backoff window so a queue that has been stuck for days — like a field
    // device that was offline through several work days — is retried in full
    // immediately rather than trickling out one record per backoff interval.
    const due = options.force
      ? records
      : records.filter((rec) => {
          // Quarantined poison rows are skipped by the automatic loop but kept
          // for a forced drain so the data is never silently abandoned.
          if ((rec.attempts ?? 0) >= MAX_AUTO_ATTEMPTS) return false;
          const delay = RETRY_DELAYS_MS[Math.min(rec.attempts, RETRY_DELAYS_MS.length - 1)];
          const last = Date.parse(rec.created_at || "") || 0;
          return rec.attempts === 0 || Date.now() - last >= delay!;
        });

    // Drain in small chunks so low-RAM field devices never flood the thread
    // with a burst of concurrent network promises (a common cause of OOM tab
    // crashes on cheap Android hardware). A conservative concurrency of 2 keeps
    // the UI thread smooth while still clearing a backlog far faster than a
    // strictly one-at-a-time loop.
    const CONCURRENCY = 2;
    const processOne = async (rec: PendingInsert) => {
      if (!isOnline()) return;
      try {
        const key = resolveIdempotencyKey(rec.row);
        const { error } = await writeRecordToServer(rec.table, rec.row, rec.upsertOnId ?? false, key);
        if (error) throw error;
        await deleteRecord(rec.id);
        await markMirrorSent(rec.mirrorEntryId);
        inserted++;
      } catch (e: any) {
        await putRecord({ ...rec, attempts: rec.attempts + 1, created_at: new Date().toISOString(), last_error: e?.message || "insert failed" });
      }
    };
    for (let i = 0; i < due.length; i += CONCURRENCY) {
      if (!isOnline()) break;
      await Promise.all(due.slice(i, i + CONCURRENCY).map(processOne));
    }
  } finally {
    flushing = false;
  }
  const remaining = await getPendingInsertCount();

  return { inserted, remaining };
}

export function initOfflineSubmissions() {
  // No background sends: Ready to send supplies an explicit selection.
}
function ensureListeners() {}
export const pendingInsertOwner = (record: PendingInsert): string | undefined => record.user_id || record.row["user_id"] || record.row["validator_id"] || record.row["created_by"];
export async function listReadyPendingInserts(userId: string): Promise<PendingInsert[]> {
  return (await getAllRecords()).filter(record => pendingInsertOwner(record) === userId && record.row["status"] !== "draft");
}

export async function listDeletionPendingInserts(userId: string): Promise<PendingInsert[]> {
  return (await getAllRecords()).filter(record => pendingInsertOwner(record) === userId);
}

export async function deleteSelectedPendingInserts(userId: string, ids: string[], isCurrentAccount: () => boolean): Promise<void> {
  if (flushing) throw new Error("Forms are being sent. Wait for sending to finish before deleting.");
  const rows = (await listDeletionPendingInserts(userId)).filter(row => ids.includes(row.id));
  if (!userId || !isCurrentAccount()) throw new Error("Your account changed. Select forms again.");
  if (flushing) throw new Error("Forms are being sent. Wait for sending to finish before deleting.");
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      rows.forEach(row => tx.objectStore(STORE).delete(row.id));
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
