import { describe, expect, it } from "vitest";
import { BACKEND_PROJECT_REF, BACKEND_PUBLISHABLE_KEY, BACKEND_URL, refOfKey, resolveBackend } from "./backendConfig";

const jwtFor = (ref: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ ref, role: "anon" }))}.sig`;
const BUILT_IN = "https://xcewvdoywubzdhzepchg.supabase.co";

describe("backend the browser talks to", () => {
  it("uses the connected backend when the build supplies nothing", () => {
    const got = resolveBackend(undefined, undefined);
    expect(got.url).toBe(BUILT_IN);
    expect(got.key.startsWith("sb_publishable_")).toBe(true);
  });

  it("never pairs the address with a key issued for another backend", () => {
    const got = resolveBackend(BUILT_IN, jwtFor("vhuixgcjmrmfowzrulac"));
    expect(got.url).toBe(BUILT_IN);
    expect(refOfKey(got.key)).toBe("");
    expect(got.key.startsWith("sb_publishable_")).toBe(true);
  });

  it("ignores half a set", () => {
    expect(resolveBackend("https://other.supabase.co", "").url).toBe(BUILT_IN);
    expect(resolveBackend("", "sb_publishable_x").url).toBe(BUILT_IN);
  });

  it("keeps a complete matching set from a self-hosted build", () => {
    expect(resolveBackend("https://abc.supabase.co/", jwtFor("abc"))).toEqual({ url: "https://abc.supabase.co", key: jwtFor("abc") });
    expect(resolveBackend("https://db.example.org", "sb_publishable_x").url).toBe("https://db.example.org");
  });

  it("gives every caller one address, key and project", () => {
    expect(BACKEND_URL).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co$/);
    expect(BACKEND_PUBLISHABLE_KEY.length).toBeGreaterThan(20);
    expect(BACKEND_URL).toContain(BACKEND_PROJECT_REF);
  });
});
