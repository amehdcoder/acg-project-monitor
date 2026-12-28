// Rules for keeping saved data in step with the server, as plain functions so they are testable: one read per
// list at a time, nothing replaced unless the server's answer is different, and when to look again.

/** While the server answers, the lists on screen are read again this often. */
export const CHECK_EVERY = 60_000;
/** After a read that got no answer (no signal), the next try comes sooner, so new data arrives soon after the connection does. */
export const RETRY_AFTER = 15_000;

export const nextCheck = (answered: boolean): number => (answered ? CHECK_EVERY : RETRY_AFTER);

/** The answer as text, to compare with what is already shown and saved. Null when it cannot be compared. */
export function fingerprint(value: unknown): string | null {
  try {
    return JSON.stringify(value) ?? null;
  } catch {
    return null;
  }
}

/** True when the server's answer differs from what the phone holds, so the screen and the saved copy change. */
export const isNew = (held: string | null, fresh: string | null): boolean => held === null || fresh === null || held !== fresh;

/** Several screens asking for the same list at the same moment share one read. */
export function sharedReads() {
  const running = new Map<string, Promise<unknown>>();
  return function read<T>(key: string, load: () => Promise<T>): Promise<T> {
    const existing = running.get(key);
    if (existing) return existing as Promise<T>;
    const started = load().finally(() => running.delete(key));
    running.set(key, started);
    return started;
  };
}

/** Rows read again, laid over the rows on screen: changed ones replaced in place, new ones first, the rest kept. */
export function mergeRows<T extends { id: string }>(shown: T[], fresh: T[]): T[] {
  const ids = new Set(fresh.map((row) => row.id));
  return [...fresh, ...shown.filter((row) => !ids.has(row.id))];
}
