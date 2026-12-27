// Google sign-in straight through the project's own Supabase sign-in service (it is not a Lovable Cloud project,
// so the Lovable sign-in broker does not serve it). The return link must be on the Supabase project's allow list.
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { supabase } from "../integrations/supabase/client";
import { readSignInLink } from "./oauth-link";

// Only Quick view has a window; the phone's type check has no DOM types.
declare const window: {
  sessionStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
  location: { href: string; origin: string; pathname: string; search: string };
  history: { state: unknown; replaceState(data: unknown, unused: string, url: string): void };
};

const FALLBACK_SCHEME = "p3cf5b83398474cc6b352a232878cbaf9";

function appLink(): string {
  const scheme = Constants.expoConfig?.scheme;
  const first = Array.isArray(scheme) ? scheme[0] : scheme;
  return `${typeof first === "string" && first ? first : FALLBACK_SCHEME}://oauth-callback`;
}

/** Marks a sign-in this tab started, so a pasted link's fragment is never taken as a session. */
const PENDING = "google-sign-in:pending";
const PENDING_MAX_AGE_MS = 10 * 60 * 1000;

function setPending(pending: boolean): void {
  try {
    /* oxlint-disable no-restricted-properties -- Quick view only: every call is behind a Platform.OS check. */
    if (pending) window.sessionStorage.setItem(PENDING, String(Date.now()));
    else window.sessionStorage.removeItem(PENDING);
    /* oxlint-enable no-restricted-properties */
  } catch {
    // Without session storage the page returns signed out and the person can try again.
  }
}

async function adopt(link: string): Promise<"signed-in" | "nothing"> {
  const outcome = readSignInLink(link);
  if (outcome.kind === "refused") throw new Error(outcome.reason);
  if (outcome.kind === "none") return "nothing";
  const { error } = await supabase.auth.setSession({ access_token: outcome.accessToken, refresh_token: outcome.refreshToken });
  if (error) throw error;
  return "signed-in";
}

// In Quick view the page leaves for Google and comes back with the session in its address, which the phone's
// Supabase client does not read by itself.
async function finishQuickViewReturn(): Promise<void> {
  if (typeof window === "undefined") return;
  let marker: string | null;
  try {
    // oxlint-disable-next-line no-restricted-properties -- Quick view only.
    marker = window.sessionStorage.getItem(PENDING);
  } catch {
    return;
  }
  if (marker === null) return;
  setPending(false);
  const link = window.location.href;
  if (readSignInLink(link).kind === "none") return;
  // The session never stays in the address bar, whether or not it is used.
  window.history.replaceState(window.history.state, "", window.location.pathname);
  if (!(Date.now() - Number(marker) < PENDING_MAX_AGE_MS)) return;
  await adopt(link).catch(() => undefined);
}

if (Platform.OS === "web") void finishQuickViewReturn();

/** Opens Google's sign-in. Resolves false when the person closed it, or when the page left to sign in (Quick view). */
export async function googleSignIn(): Promise<boolean> {
  if (Platform.OS === "web") {
    setPending(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setPending(false);
      throw error;
    }
    return false;
  }

  const returnTo = appLink();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: returnTo, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Sign-in could not be started.");
  const result = await WebBrowser.openAuthSessionAsync(data.url, returnTo);
  if (result.type !== "success") return false;
  // Never log the returned link: its fragment carries the session.
  if ((await adopt(result.url)) === "nothing") throw new Error("Sign-in returned no session.");
  return true;
}
