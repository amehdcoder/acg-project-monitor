import { expect, test } from "bun:test";

import { add, refusalFor, sendable, settle, type OutboxItem } from "./outbox-core";

const entry = (id: string, createdAt: string) => ({ id, kind: "form" as const, title: id, createdAt, payload: {} });

test("an entry saved twice waits only once", () => {
  const once = add([], entry("a", "2026-01-01T00:00:00Z"));
  expect(add(once, entry("a", "2026-01-02T00:00:00Z"))).toHaveLength(1);
});

test("a sent entry leaves the list; one that failed without signal stays and is retried", () => {
  let items: OutboxItem[] = add(add([], entry("a", "2026-01-02T00:00:00Z")), entry("b", "2026-01-01T00:00:00Z"));
  items = settle(items, "a", { ok: false, refused: null });
  expect(items.find((i) => i.id === "a")?.attempts).toBe(1);
  expect(sendable(items).map((i) => i.id)).toEqual(["b", "a"]);
  items = settle(items, "b", { ok: true });
  expect(items.map((i) => i.id)).toEqual(["a"]);
});

test("an entry the server refused is kept but not sent again by itself", () => {
  const items = settle(add([], entry("a", "2026-01-01T00:00:00Z")), "a", { ok: false, refused: "Not allowed" });
  expect(items).toHaveLength(1);
  expect(sendable(items)).toEqual([]);
});

test("only replies about the entry itself count as refused", () => {
  expect(refusalFor(403, "Not allowed")).toBe("Not allowed");
  expect(refusalFor(400, "")).toBe("The server did not accept this entry");
  expect(refusalFor(401, "Sign-in required")).toBeNull();
  expect(refusalFor(500, "Internal error")).toBeNull();
  expect(refusalFor(null, "Network request failed")).toBeNull();
});
