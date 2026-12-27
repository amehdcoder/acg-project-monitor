// Who is signed in on this phone. Every screen reads sign-in through this file only.
//
// Signing in happens once and needs the internet. From then on the phone remembers the account: the app opens
// without signal, and nothing short of the person signing out or removing the app asks for the sign-in screen
// again. If the server ever stops accepting the stored sign-in (a changed password, an account signed out
// everywhere), the app still opens with all its saved work; only sending and downloading ask the person to
// confirm their account. Saved work always stays with the account that made it.
import { useSyncExternalStore } from "react";

import { lovable, NativeSignInError } from "../integrations/lovable";
import { supabase } from "../integrations/supabase/client";
import { resetBlankForms } from "./blank-forms";
import { resetEntries } from "./entries";
import { readDeviceJson, setStorageAccount, writeDeviceJson } from "./storage";
import { signIn as signInWithPassword } from "./supabase-auth";

interface Account {
  userId: string;
  email: string;
}

interface State {
  loading: boolean;
  account: Account | null;
  /** False when the phone remembers the account but the server no longer accepts its stored sign-in. */
  connected: boolean;
}

const REMEMBERED = "account";

let state: State = { loading: true, account: null, connected: false };
let started = false;
let leaving = false;
const listeners = new Set<() => void>();

function apply(account: Account | null, remember: boolean, connected = account !== null) {
  const changed = state.account?.userId !== account?.userId;
  if (changed) {
    // Set before any screen renders for the new account, so nothing is read from the previous one.
    setStorageAccount(account?.userId ?? null);
    resetEntries();
    resetBlankForms();
  }
  if (changed || state.loading || state.account?.email !== account?.email || state.connected !== connected) {
    state = { loading: false, account, connected };
    listeners.forEach((listener) => listener());
  }
  if (remember) void writeDeviceJson(REMEMBERED, account);
}

function start() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) apply({ userId: session.user.id, email: session.user.email ?? "" }, true);
    else if (event === "SIGNED_OUT") {
      // Only the person's own Sign out forgets the account. When the server ends the sign-in, the phone keeps
      // the account and its saved work, and asks for confirmation only before sending or downloading.
      if (leaving || !state.account) apply(null, true);
      else apply(state.account, false, false);
    }
  });
  void (async () => {
    // The remembered account opens at once: renewing a lapsed sign-in can take half a minute without signal.
    const remembered = await readDeviceJson<Account>(REMEMBERED);
    if (remembered?.userId && state.loading) apply(remembered, false);
    const { data, error } = await supabase.auth.getSession().catch((failure: unknown) => ({ data: { session: null }, error: failure }));
    if (data.session?.user) apply({ userId: data.session.user.id, email: data.session.user.email ?? "" }, true);
    // No error and no stored sign-in: a remembered account stays open and is asked to confirm when it goes online.
    else if (!error) {
      if (remembered?.userId) apply(state.account ?? remembered, false, false);
      else apply(null, true);
    } else if (state.loading) apply(null, false);
  })();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
};

export function useSession(): { signedIn: boolean; loading: boolean; email: string | null; connected: boolean } {
  const current = useSyncExternalStore(subscribe, () => state, () => state);
  return { signedIn: current.account !== null, loading: current.loading, email: current.account?.email ?? null, connected: current.connected };
}

const failure = (error: unknown) => {
  const name = error instanceof Error ? error.name : "";
  const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : null;
  const message = error instanceof Error ? error.message : "";
  const offline = name === "AuthRetryableFetchError" || status === 0 || /network request failed|failed to fetch|load failed/i.test(message);
  return Object.assign(new Error("Sign-in failed"), { offline });
};

/** Rejects with `offline: true` when the phone could not reach the server, so the screen can say which it was. */
export async function signIn(email: string, password: string): Promise<void> {
  try {
    await signInWithPassword(email, password);
  } catch (error) {
    throw failure(error);
  }
}

/** Opens Google's sign-in. Resolves false when the person closed it without signing in. */
export async function signInWithGoogle(): Promise<boolean> {
  const result = await lovable.auth.signInWithOAuth("google");
  if (!result.error) return true;
  if (result.error instanceof NativeSignInError && result.error.code === "cancelled") return false;
  throw failure(result.error);
}

export async function signOut(): Promise<void> {
  leaving = true;
  // "local" ends the sign-in on this phone even without signal. Saved work stays under the account that made it.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  apply(null, true);
  leaving = false;
}
