// Who is signed in on this phone. Every screen reads sign-in through this file only.
//
// The phone's encrypted sign-in store is created by Lovable Cloud after the app is first added, so until
// `lib/supabase-auth.ts` exists there is nothing to sign in with: `signInReady` stays false and the sign-in
// screen says so instead of offering a form that cannot work. Once that file exists, this file re-exports its
// `useSession`, `signIn` and `signOut` and sets `signInReady` to true; no screen changes.
import { useEffect, useState } from "react";

import { getAccessToken } from "./api-auth";
import { resetOutbox } from "./outbox";
import { clearPersonalData } from "./storage";

export const signInReady: boolean = false;

export function useSession(): { signedIn: boolean; loading: boolean } {
  const [state, setState] = useState({ signedIn: false, loading: true });
  useEffect(() => {
    let live = true;
    getAccessToken()
      .then((token) => live && setState({ signedIn: !!token, loading: false }))
      .catch(() => live && setState({ signedIn: false, loading: false }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export async function signIn(_email: string, _password: string): Promise<void> {
  throw new Error("Sign-in is not connected on this phone yet");
}

export async function signOut(): Promise<void> {
  // Saved copies and drafts belong to the account that made them; the next person must not see them.
  await clearPersonalData();
  resetOutbox();
}
