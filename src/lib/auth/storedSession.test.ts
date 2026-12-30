import { describe, expect, it } from "vitest";
import { dropForeignSessions, readStoredSession, sessionKeyFor } from "./storedSession";

const NOW = "https://newproject.supabase.co";
const store = (entries: Record<string, string>) => {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => void map.delete(k),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
};
const saved = (id: string) => JSON.stringify({ access_token: "a", refresh_token: "r", user: { id } });

describe("saved sign-in for the current backend", () => {
  it("names the entry the backend client uses", () => {
    expect(sessionKeyFor(NOW)).toBe("sb-newproject-auth-token");
    expect(sessionKeyFor("not a url")).toBeNull();
  });

  it("never takes a sign-in saved for an earlier backend as the current one", () => {
    const s = store({ "sb-oldproject-auth-token": saved("old-user") });
    expect(readStoredSession(s, NOW)).toBeNull();
  });

  it("reads the sign-in saved for the current backend, in either saved shape", () => {
    expect(readStoredSession(store({ "sb-newproject-auth-token": saved("u1") }), NOW)?.user.id).toBe("u1");
    const wrapped = JSON.stringify({ currentSession: { access_token: "a", user: { id: "u2" } } });
    expect(readStoredSession(store({ "sb-newproject-auth-token": wrapped }), NOW)?.user.id).toBe("u2");
  });

  it("treats unreadable or empty entries as signed out", () => {
    expect(readStoredSession(store({ "sb-newproject-auth-token": "{broken" }), NOW)).toBeNull();
    expect(readStoredSession(store({ "sb-newproject-auth-token": "null" }), NOW)).toBeNull();
    expect(readStoredSession(null, NOW)).toBeNull();
  });

  it("removes only sign-ins saved for other backends", () => {
    const s = store({
      "sb-oldproject-auth-token": saved("old"),
      "sb-oldproject-auth-token-code-verifier": "v",
      "sb-newproject-auth-token": saved("u1"),
      "sb-newproject-auth-token-code-verifier": "v",
      "amehnities-theme": "dark",
      "saved-forms": "[]",
    });
    expect(dropForeignSessions(s, NOW).sort()).toEqual(["sb-oldproject-auth-token", "sb-oldproject-auth-token-code-verifier"]);
    expect([...s.map.keys()].sort()).toEqual(["amehnities-theme", "saved-forms", "sb-newproject-auth-token", "sb-newproject-auth-token-code-verifier"]);
  });

  it("removes nothing when the current backend cannot be named", () => {
    const s = store({ "sb-oldproject-auth-token": saved("old") });
    expect(dropForeignSessions(s, "not a url")).toEqual([]);
    expect(s.map.size).toBe(1);
  });
});
