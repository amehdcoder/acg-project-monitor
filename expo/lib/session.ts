// Who is signed in on this phone. Every screen reads sign-in through this file only.
//
// Signing in happens once and needs the internet. From then on the phone remembers the account: the app opens
// without signal, and nothing short of the person signing out or removing the app asks for the sign-in screen
// again. If the server ever stops accepting the stored sign-in (a changed password, an account signed out
// everywhere), the app still opens with all its saved work; only sending and downloading ask the person to
// confirm their account. Saved work always stays with the account that made it.
import { useSyncExternalStore } from "react";

import { supabase } from "../integrations/supabase/client";
import { keepDeviceForms, resetBlankForms } from "./blank-forms";
import { deviceHome, forgetDevice, join } from "./device";
import { deviceAccountId } from "./device-core";
import { resetEntries } from "./entries";
import { googleSignIn } from "./google-sign-in";
import { readDeviceJson, setStorageAccount, writeDeviceJson, writeJson } from "./storage";
import { signIn as signInWithPassword } from "./supabase-auth";

/** The project a phone joined without an account, and the collector or device name it gave. */
export interface JoinedProject {
  projectId: string;
  projectName: string;
  label: string;
}

interface Account {
  userId: string;
  email: string;
  /** Set when the phone joined a project with its code instead of signing in. */
  device?: JoinedProject | undefined;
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
  if (changed || state.loading || state.account?.email !== account?.email || state.account?.device?.projectName !== account?.device?.projectName || state.connected !== connected) {
    state = { loading: false, account, connected };
    listeners.forEach((listener) => listener());
  }
  if (remember) void writeDeviceJson(REMEMBERED, account);
}

function start() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    // A phone that joined a project by code has no sign-in to gain or lose.
    if (state.account?.device) return;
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
    // A joined project stays open: its access is checked by the server each time the phone sends or downloads.
    if (remembered?.device) return;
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

export function useSession(): { signedIn: boolean; loading: boolean; email: string | null; connected: boolean; device: JoinedProject | null } {
  const current = useSyncExternalStore(subscribe, () => state, () => state);
  return { signedIn: current.account !== null, loading: current.loading, email: current.account?.email ?? null, connected: current.connected, device: current.account?.device ?? null };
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
  try {
    return await googleSignIn();
  } catch (error) {
    throw failure(error);
  }
}

/**
 * Joins a project without an account: its code (scanned or typed), its PIN when it has one, and a name for this
 * phone. Needs a connection once. Every form the project gives joined phones is kept at once, so the phone can
 * collect without signal from then on. Rejects with `offline: true` when the server could not be reached, or with
 * the server's own words in `reason`.
 */
export async function joinAsDevice(input: { code: string; pin?: string; label: string }): Promise<{ projectName: string; forms: number }> {
  let workspace;
  try {
    workspace = await join(input);
  } catch (error) {
    const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : null;
    const body = (error as { body?: unknown } | null)?.body;
    const reason = body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string" ? (body as { error: string }).error : "";
    throw Object.assign(new Error("Joining failed"), { offline: status === null, reason });
  }
  const account: Account = { userId: deviceAccountId(workspace.project.id), email: "", device: { projectId: workspace.project.id, projectName: workspace.project.name, label: workspace.label } };
  // Kept before any screen opens, so the first thing the collector sees is their forms.
  setStorageAccount(account.userId);
  resetEntries();
  resetBlankForms();
  // Asked now, while there is a connection: whether the project has Beneficiary Records for the Records tab.
  await writeJson("saved:home", await deviceHome(workspace));
  const kept = await keepDeviceForms(workspace);
  apply(account, true);
  return { projectName: workspace.project.name, forms: kept.downloaded };
}

export async function signOut(): Promise<void> {
  leaving = true;
  // Leaving a joined project forgets its access only: drafts and unsent entries stay for when it is joined again.
  if (state.account?.device) await forgetDevice();
  // "local" ends the sign-in on this phone even without signal. Saved work stays under the account that made it.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  apply(null, true);
  leaving = false;
}
