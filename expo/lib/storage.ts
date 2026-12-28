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
