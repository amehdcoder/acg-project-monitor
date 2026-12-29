// Small JSON store on the phone. Holds what must survive without signal: downloaded forms, drafts, entries ready
// to send and saved copies of lists. Sign-in tokens never go here; the sign-in module keeps those encrypted.
//
// Everything is kept under the signed-in account, so two people sharing a phone never see each other's work and
// signing out loses nothing: the same person finds their drafts and unsent entries when they sign in again.
import AsyncStorage from "@react-native-async-storage/async-storage";

let account: string | null = null;

/** Names whose saved work the store reads and writes. With nobody signed in, nothing is read or written. */
export function setStorageAccount(userId: string | null) {
  account = userId;
}

/** Whose saved work is open, as a tag for work that must never cross accounts. */
export const storageAccount = (): string => account ?? "";

const scoped = (key: string): string | null => (account ? `u:${account}:${key}` : null);

export async function readJson<T>(key: string): Promise<T | null> {
  const full = scoped(key);
  if (!full) return null;
  try {
    const raw = await AsyncStorage.getItem(full);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * A read that tells "nothing is kept" apart from "the phone could not read it". Lists of the person's own work are
 * read this way: a failed read must never be taken for an empty list and then saved over the real one.
 * `damaged` marks a value that is there but can no longer be understood.
 */
export type Stored<T> = { ok: true; value: T | null } | { ok: false; damaged: boolean };

export async function readStored<T>(key: string): Promise<Stored<T>> {
  const full = scoped(key);
  if (!full) return { ok: true, value: null };
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(full);
  } catch {
    return { ok: false, damaged: false };
  }
  if (raw === null) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) as T };
  } catch {
    return { ok: false, damaged: true };
  }
}

/** The names kept under this account that start with `prefix`. Null when the phone could not list them. */
export async function listKeys(prefix: string): Promise<string[] | null> {
  const full = scoped(prefix);
  if (!full) return [];
  try {
    const cut = full.length - prefix.length;
    return (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(full)).map((key) => key.slice(cut));
  } catch {
    return null;
  }
}

/** Reads many values at once. A value that cannot be understood is named in `damaged` and left where it is. */
export async function readAll<T>(keys: string[]): Promise<{ values: Map<string, T>; damaged: string[] } | null> {
  const values = new Map<string, T>();
  const damaged: string[] = [];
  const full = keys.map(scoped);
  if (!full.length || full.some((key) => key === null)) return { values, damaged };
  try {
    const rows = await AsyncStorage.multiGet(full as string[]);
    rows.forEach(([, raw], at) => {
      const key = keys[at];
      if (key === undefined || raw === null) return;
      try {
        values.set(key, JSON.parse(raw) as T);
      } catch {
        damaged.push(key);
      }
    });
    return { values, damaged };
  } catch {
    return null;
  }
}

/** Keeps several values together. Resolves false when the phone could not keep them. */
export async function writeAll(pairs: [string, unknown][]): Promise<boolean> {
  if (!pairs.length) return true;
  const full: [string, string][] = [];
  for (const [key, value] of pairs) {
    const name = scoped(key);
    if (!name) return false;
    full.push([name, JSON.stringify(value)]);
  }
  try {
    await AsyncStorage.multiSet(full);
    return true;
  } catch {
    return false;
  }
}

/** Resolves false when the phone could not keep the value, so the caller can say so instead of losing it quietly. */
export async function writeJson(key: string, value: unknown): Promise<boolean> {
  const full = scoped(key);
  if (!full) return false;
  try {
    await AsyncStorage.setItem(full, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export async function removeKey(key: string): Promise<void> {
  const full = scoped(key);
  if (!full) return;
  try {
    await AsyncStorage.removeItem(full);
  } catch {
    // Nothing to do: the entry is simply still there.
  }
}

export async function removeKeys(keys: string[]): Promise<void> {
  const full = keys.map(scoped).filter((key): key is string => key !== null);
  if (!full.length) return;
  try {
    await AsyncStorage.multiRemove(full);
  } catch {
    // Left in place; nothing lists them any more.
  }
}

/** The one value kept outside any account: who last signed in on this phone. */
export async function readDeviceJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`device:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeDeviceJson(key: string, value: unknown): Promise<void> {
  try {
    if (value === null) await AsyncStorage.removeItem(`device:${key}`);
    else await AsyncStorage.setItem(`device:${key}`, JSON.stringify(value));
  } catch {
    // The person is asked to sign in again next time; their saved work is untouched.
  }
}
