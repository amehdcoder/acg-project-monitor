// The list of entries waiting to send, as plain data. Kept apart from storage and the network so its rules are testable.

export type OutboxKind = "form" | "beneficiary" | "service";

export interface OutboxItem {
  /** Also the id the server stores, so sending the same entry twice never creates a second one. */
  id: string;
  kind: OutboxKind;
  /** What the person sees in the waiting list: the form's or the person's name. */
  title: string;
  createdAt: string;
  payload: Record<string, unknown>;
  attempts: number;
  /** Set when the server refused the entry itself; it then waits for the person, not for signal. */
  refused: string | null;
}

export type SendResult = { ok: true } | { ok: false; refused: string | null };

export function add(items: OutboxItem[], item: Omit<OutboxItem, "attempts" | "refused">): OutboxItem[] {
  if (items.some((existing) => existing.id === item.id)) return items;
  return [...items, { ...item, attempts: 0, refused: null }];
}

export function settle(items: OutboxItem[], id: string, result: SendResult): OutboxItem[] {
  if (result.ok) return items.filter((item) => item.id !== id);
  return items.map((item) => (item.id === id ? { ...item, attempts: item.attempts + 1, refused: result.refused } : item));
}

/** Entries worth sending now: those the server has not refused, oldest first. */
export function sendable(items: OutboxItem[]): OutboxItem[] {
  return items.filter((item) => item.refused === null).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * A reply that says the entry itself is wrong (bad input, not allowed, not found) will fail again unchanged,
 * so it is kept for the person to see. Anything else (no signal, a busy server, a lapsed sign-in) is retried.
 */
export function refusalFor(status: number | null, message: string): string | null {
  if (status === 400 || status === 403 || status === 404 || status === 409) return message || "The server did not accept this entry";
  return null;
}
