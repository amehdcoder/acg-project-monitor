// Who is signed in on this phone. Every screen reads sign-in through this file only.
//
// Signing in needs the internet once. After that the phone remembers the account, so the app opens without
// signal and shows that person's downloaded forms, drafts and unsent entries. Only signing out, or the server
// ending the sign-in, asks for the password again; saved work stays with its account either way.
import { useSyncExternalStore } from "react";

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
}

const REMEMBERED = "account";

let state: State = { loading: true, account: null };
let started = false;
const listeners = new Set<() => void>();

function apply(account: Account | null, remember: boolean) {
  const changed = state.account?.userId !== account?.userId;
  if (changed) {
    // Set before any screen renders for the new account, so nothing is read from the previous one.
    setStorageAccount(account?.userId ?? null);
    resetEntries();
    resetBlankForms();
  }
  if (changed || state.loading || state.account?.email !== account?.email) {
    state = { loading: false, account };
    listeners.forEach((listener) => listener());
  }
  if (remember) void writeDeviceJson(REMEMBERED, account);
}

function start() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) apply({ userId: session.user.id, email: session.user.email ?? "" }, true);
    // Sent when the person signs out or the server no longer accepts the sign-in. Having no signal never sends it.
    else if (event === "SIGNED_OUT") apply(null, true);
  });
  void (async () => {
    // The remembered account opens at once: renewing a lapsed sign-in can take half a minute without signal.
    const remembered = await readDeviceJson<Account>(REMEMBERED);
    if (remembered?.userId && state.loading) apply(remembered, false);
    const { data, error } = await supabase.auth.getSession().catch((failure: unknown) => ({ data: { session: null }, error: failure }));
    if (data.session?.user) apply({ userId: data.session.user.id, email: data.session.user.email ?? "" }, true);
    // No error and no sign-in means there is none kept on this phone; an error means it could not be renewed yet.
    else if (!error) apply(null, true);
    else if (state.loading) apply(null, false);
  })();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
};

export function useSession(): { signedIn: boolean; loading: boolean; email: string | null } {
  const current = useSyncExternalStore(subscribe, () => state, () => state);
  return { signedIn: current.account !== null, loading: current.loading, email: current.account?.email ?? null };
}

/** Rejects with `offline: true` when the phone could not reach the server, so the screen can say which it was. */
export async function signIn(email: string, password: string): Promise<void> {
  try {
    await signInWithPassword(email, password);
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : null;
    throw Object.assign(new Error("Sign-in failed"), { offline: name === "AuthRetryableFetchError" || status === 0 });
  }
}

export async function signOut(): Promise<void> {
  // "local" ends the sign-in on this phone even without signal. Saved work stays under the account that made it.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  apply(null, true);
}
