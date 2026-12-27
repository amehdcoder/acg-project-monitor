// Small JSON store on the phone. Holds what must survive without signal: saved copies of lists and forms,
// drafts, and entries waiting to send. Sign-in tokens never go here; the sign-in module keeps those encrypted.
import AsyncStorage from "@react-native-async-storage/async-storage";

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or unavailable store must never stop the person working; the next save tries again.
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // Nothing to do: the entry is simply still there.
  }
}

/** Keys that start with `prefix`, with the prefix removed. */
export async function listKeys(prefix: string): Promise<string[]> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    return keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
  } catch {
    return [];
  }
}

/** Removes every saved copy that belongs to the signed-in person, so the next account never sees it. */
export async function clearPersonalData(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((key) => /^(saved|draft|outbox):/.test(key));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {
    // Left in place; the next sign-in overwrites the saved copies it uses.
  }
}
