// Renews this phone's sign-in after the server answers that it has lapsed. Kept apart from session.ts so the
// modules that send and download can use it without importing the screens' session state.
import { supabase } from "../integrations/supabase/client";
import { collectorToken } from "./device";
import { isDeviceAccount } from "./device-core";
import { storageAccount } from "./storage";

/** Resolves true when the phone holds a fresh sign-in again, so the call that was refused can be tried once more. */
export async function renewSignIn(): Promise<boolean> {
  // A joined phone has no sign-in: its access to Records and Quizzes is asked for again with its device token.
  if (isDeviceAccount(storageAccount() ?? "")) return (await collectorToken(true)) !== null;
  try {
    const { data, error } = await supabase.auth.refreshSession();
    return !error && !!data.session;
  } catch {
    return false;
  }
}

/** What the server said was wrong, in its own words, when it gave any. */
export function serverReason(error: unknown): string {
  const body = (error as { body?: unknown } | null)?.body;
  const reason = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  return typeof reason === "string" ? reason : "";
}
