import { describe, expect, it } from "bun:test";

import { readSignInLink } from "./oauth-link";

describe("the link Google sign-in returns to", () => {
  it("carries the session in its fragment", () => {
    expect(readSignInLink("app://oauth-callback#access_token=a.b.c&refresh_token=r1&token_type=bearer")).toEqual({ kind: "session", accessToken: "a.b.c", refreshToken: "r1" });
  });

  it("reports a refusal from the fragment or the query, never as a session", () => {
    expect(readSignInLink("app://oauth-callback#error=access_denied&error_description=Signups+not+allowed")).toEqual({ kind: "refused", reason: "Signups not allowed" });
    expect(readSignInLink("https://x.test/?error=server_error#access_token=a&refresh_token=r")).toEqual({ kind: "refused", reason: "server_error" });
  });

  it("is nothing when half a session or no session came back", () => {
    expect(readSignInLink("app://oauth-callback#access_token=a")).toEqual({ kind: "none" });
    expect(readSignInLink("app://oauth-callback?access_token=a&refresh_token=r")).toEqual({ kind: "none" });
    expect(readSignInLink("https://x.test/")).toEqual({ kind: "none" });
  });
});
