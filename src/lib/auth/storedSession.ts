import { BACKEND_URL } from "@/integrations/backendConfig";
import type { Session } from "@supabase/supabase-js";

/**
 * The sign-in this browser saved for the backend the app talks to now.
 *
 * A browser keeps one saved sign-in per backend it has ever used. Only the one for the current backend
 * can load data: a sign-in saved for an earlier backend paints the app as signed in while every request
 * goes out as a signed-out visitor, and signing out cannot clear it. Everything that asks "is someone
 * signed in on this device?" must ask here, never by scanning for any `sb-*-auth-token` entry.
 */
type Readable = Pick<Storage, "getItem">;
type Sweepable = Pick<Storage, "getItem" | "removeItem" | "key" | "length">;

const SAVED = /^sb-[a-z0-9-]+-auth-token(-code-verifier|-user)?$/i;

/** The entry the backend client saves its sign-in under: `sb-<first host label>-auth-token`. */
export function sessionKeyFor(backendUrl: string = BACKEND_URL): string | null {
  try {
    const label = new URL(backendUrl).hostname.split(".")[0];
    return label ? `sb-${label}-auth-token` : null;
  } catch {
    return null;
  }
}

/** The saved sign-in for the current backend, or null. Never one saved for another backend. */
export function readStoredSession(storage: Readable | null | undefined, backendUrl: string = BACKEND_URL): Session | null {
  const key = sessionKeyFor(backendUrl);
  if (!storage || !key) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const stored = (parsed as { currentSession?: unknown }).currentSession ?? parsed;
    const id = (stored as { user?: { id?: unknown } } | null)?.user?.id;
    return typeof id === "string" && id ? (stored as Session) : null;
  } catch {
    return null;
  }
}

/** Removes sign-ins saved for backends the app no longer talks to; returns the entries removed. */
export function dropForeignSessions(storage: Sweepable | null | undefined, backendUrl: string = BACKEND_URL): string[] {
  const own = sessionKeyFor(backendUrl);
  // Without knowing our own entry nothing can be told apart, so nothing is removed.
  if (!storage || !own) return [];
  const dropped: string[] = [];
  try {
    const names: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const name = storage.key(i);
      if (name) names.push(name);
    }
    for (const name of names) {
      if (!SAVED.test(name) || name.toLowerCase().startsWith(own.toLowerCase())) continue;
      storage.removeItem(name);
      dropped.push(name);
    }
  } catch {
    /* storage can be blocked in private mode */
  }
  return dropped;
}

const browserStorage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/** The saved sign-in on this device for the current backend. */
export const storedSession = (): Session | null => readStoredSession(browserStorage());
