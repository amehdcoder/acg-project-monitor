// Reads what Google sign-in hands back in the link the sign-in page returns to. No device code, so it can be tested.

export type LinkOutcome =
  | { kind: "session"; accessToken: string; refreshToken: string }
  | { kind: "refused"; reason: string }
  | { kind: "none" };

/** The sign-in server puts the session in the link's fragment, and a refusal in the fragment or the query. */
export function readSignInLink(link: string): LinkOutcome {
  const hashAt = link.indexOf("#");
  const fragment = new URLSearchParams(hashAt === -1 ? "" : link.slice(hashAt + 1));
  const beforeHash = hashAt === -1 ? link : link.slice(0, hashAt);
  const queryAt = beforeHash.indexOf("?");
  const query = new URLSearchParams(queryAt === -1 ? "" : beforeHash.slice(queryAt + 1));

  const refused = fragment.get("error") ?? query.get("error");
  if (refused) return { kind: "refused", reason: fragment.get("error_description") ?? query.get("error_description") ?? refused };
  const accessToken = fragment.get("access_token");
  const refreshToken = fragment.get("refresh_token");
  if (accessToken && refreshToken) return { kind: "session", accessToken, refreshToken };
  return { kind: "none" };
}
