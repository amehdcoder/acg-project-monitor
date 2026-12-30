// Filled-in entries kept on this phone, as plain data: a draft is still being filled in, a ready entry is
// complete and waits for the person to send it, a sent entry is on the server. Kept apart from storage and the
// network so its rules are testable.

import type { LocalPhoto } from "./photos-core";

export type EntryKind = "form" | "microplan" | "special" | "kobo" | "beneficiary" | "service" | "document" | "cdd" | "followup" | "casesearch" | "referral" | "assessment" | "verification" | "step";
export type EntryStatus = "draft" | "ready" | "sent";

export interface Entry {
  /** Also the id the server stores, so sending the same entry twice never creates a second one. */
  id: string;
  kind: EntryKind;
  status: EntryStatus;
  /** What the person sees in the lists: the form's name, the person registered or the service given. */
  title: string;
  /** The project it belongs to, shown under the title. */
  detail: string | null;
  formId: string | null;
  /** The project the entry was made in. Entries made before projects could be switched carry none. */
  projectId?: string | null | undefined;
  createdAt: string;
  updatedAt: string;
  finalizedAt: string | null;
  sentAt: string | null;
  attempts: number;
  /** Set when the server refused the entry itself; it stays in Ready to send for the person to see. */
  refused: string | null;
  /** Set when the server was reached but failed on this entry; it stays ready and the others are still sent. */
  stuck?: string | null;
  /** Registrations and services carry what is sent here. A form's answers are stored apart, one item per entry. */
  payload: Record<string, unknown> | null;
  /** Pictures kept on this phone for the entry; they are stored on the server first, then named in what is sent. */
  photos?: LocalPhoto[] | undefined;
  /** Something the person should know about a sent entry, such as a picture the server would not keep. */
  note?: string | null | undefined;
}

/**
 * `lapsed` marks an entry the server would not take because this phone's sign-in needs confirming; `stuck` one the
 * server was reached for but failed on, which says nothing about the entries after it.
 */
export type SendResult = { ok: true; note?: string | null } | { ok: false; refused: string | null; lapsed?: boolean; stuck?: string | null };

export interface NewEntry {
  id: string;
  kind: EntryKind;
  title: string;
  detail: string | null;
  formId: string | null;
  projectId?: string | null | undefined;
}

/** Sent entries kept in the Sent list; older ones drop off so the list cannot fill the phone. */
export const SENT_KEPT = 200;

/** Starts a draft or notes that one changed. A finalized or sent entry is never turned back into a draft. */
export function upsertDraft(entries: Entry[], entry: NewEntry, now: string): Entry[] {
  const existing = entries.find((item) => item.id === entry.id);
  if (!existing) {
    return [...entries, { ...entry, status: "draft", createdAt: now, updatedAt: now, finalizedAt: null, sentAt: null, attempts: 0, refused: null, payload: null }];
  }
  if (existing.status !== "draft") return entries;
  return entries.map((item) => (item.id === entry.id ? { ...item, title: entry.title, detail: entry.detail, updatedAt: now } : item));
}

/** Marks an entry complete. It waits in Ready to send until the person sends it. */
export function finalize(entries: Entry[], entry: NewEntry, now: string, payload: Record<string, unknown> | null = null, photos: LocalPhoto[] = []): Entry[] {
  const existing = entries.find((item) => item.id === entry.id);
  if (existing?.status === "sent") return entries;
  const ready: Entry = {
    ...entry,
    status: "ready",
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    finalizedAt: now,
    sentAt: null,
    attempts: existing?.attempts ?? 0,
    refused: null,
    payload,
    ...(photos.length ? { photos } : {}),
  };
  return existing ? entries.map((item) => (item.id === entry.id ? ready : item)) : [...entries, ready];
}

export function settle(entries: Entry[], id: string, result: SendResult, now: string): Entry[] {
  const next = entries.map((item): Entry => {
    if (item.id !== id || item.status !== "ready") return item;
    if (result.ok) return { ...item, status: "sent", sentAt: now, updatedAt: now, refused: null, stuck: null, payload: null, photos: undefined, note: result.note ?? null };
    return { ...item, attempts: item.attempts + 1, refused: result.refused, stuck: result.stuck ?? null };
  });
  const sent = listOf(next, "sent");
  if (sent.length <= SENT_KEPT) return next;
  const dropped = new Set(sent.slice(SENT_KEPT).map((item) => item.id));
  return next.filter((item) => !dropped.has(item.id));
}

export function remove(entries: Entry[], ids: string[]): Entry[] {
  const gone = new Set(ids);
  return entries.filter((item) => !gone.has(item.id));
}

const moment = (entry: Entry): string => entry.sentAt ?? entry.finalizedAt ?? entry.updatedAt;

/** One list as the person reads it. Ready entries oldest first, the order they are sent in; the others newest first. */
export function listOf(entries: Entry[], status: EntryStatus): Entry[] {
  const list = entries.filter((item) => item.status === status);
  return list.sort((a, b) => (status === "ready" ? moment(a).localeCompare(moment(b)) : moment(b).localeCompare(moment(a))));
}

export function counts(entries: Entry[]): Record<EntryStatus, number> {
  const total = { draft: 0, ready: 0, sent: 0 };
  for (const entry of entries) total[entry.status]++;
  return total;
}

/**
 * A reply that says the entry itself is wrong (bad input, not allowed, not found) will fail again unchanged,
 * so the reason is kept for the person to see. Anything else (no signal, a busy server, a lapsed sign-in) is
 * simply still ready.
 */
export function refusalFor(status: number | null, message: string): string | null {
  if (status === 400 || status === 403 || status === 404 || status === 409 || status === 413 || status === 422) return message || "The server did not accept this entry";
  return null;
}

export const SERVER_TROUBLE = "The server could not save this entry just now. It is kept here; try again later.";

/**
 * What one failed attempt means. No answer at all is no connection, and the entries after it would fail the same
 * way. An answer that is neither a refusal nor a lapsed sign-in is the server's own trouble with this one entry:
 * it must not hold back the entries behind it.
 */
export function failureFor(status: number | null, message: string): Exclude<SendResult, { ok: true }> {
  const refused = refusalFor(status, message);
  if (refused !== null) return { ok: false, refused };
  if (status === null) return { ok: false, refused: null };
  if (status === 401) return { ok: false, refused: null, lapsed: true };
  return { ok: false, refused: null, stuck: SERVER_TROUBLE };
}
