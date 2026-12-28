import { expect, test } from "bun:test";

import { counts, failureFor, finalize, listOf, refusalFor, remove, settle, upsertDraft, SENT_KEPT, SERVER_TROUBLE, type Entry } from "./entries-core";

const form = (id: string) => ({ id, kind: "form" as const, title: `Form ${id}`, detail: "Accelerate", formId: "f1" });

test("a form being filled in is a draft, and saving it again keeps one draft", () => {
  const once = upsertDraft([], form("a"), "2026-01-01T00:00:00Z");
  const twice = upsertDraft(once, form("a"), "2026-01-01T00:05:00Z");
  expect(twice).toHaveLength(1);
  expect(counts(twice)).toEqual({ draft: 1, ready: 0, sent: 0 });
  expect(twice[0]?.updatedAt).toBe("2026-01-01T00:05:00Z");
});

test("a finalized form moves from Drafts to Ready to send and stays there until it is sent", () => {
  const draft = upsertDraft([], form("a"), "2026-01-01T00:00:00Z");
  const ready = finalize(draft, form("a"), "2026-01-01T00:10:00Z");
  expect(counts(ready)).toEqual({ draft: 0, ready: 1, sent: 0 });
  // A late autosave must not pull a finalized form back into Drafts.
  expect(upsertDraft(ready, form("a"), "2026-01-01T00:11:00Z")).toBe(ready);
});

test("sending without signal leaves the entry ready; a successful send moves it to Sent", () => {
  const ready = finalize([], form("a"), "2026-01-01T00:00:00Z");
  const failed = settle(ready, "a", { ok: false, refused: null }, "2026-01-01T01:00:00Z");
  expect(counts(failed)).toEqual({ draft: 0, ready: 1, sent: 0 });
  expect(failed[0]?.attempts).toBe(1);
  const sent = settle(failed, "a", { ok: true }, "2026-01-01T02:00:00Z");
  expect(counts(sent)).toEqual({ draft: 0, ready: 0, sent: 1 });
  expect(sent[0]?.sentAt).toBe("2026-01-01T02:00:00Z");
});

test("an entry the server refused stays in Ready to send with the reason", () => {
  const ready = finalize([], form("a"), "2026-01-01T00:00:00Z");
  const refused = settle(ready, "a", { ok: false, refused: "Form not found" }, "2026-01-01T01:00:00Z");
  expect(listOf(refused, "ready")[0]?.refused).toBe("Form not found");
});

test("a sent entry is never sent or finalized again", () => {
  const sent = settle(finalize([], form("a"), "2026-01-01T00:00:00Z"), "a", { ok: true }, "2026-01-01T01:00:00Z");
  expect(finalize(sent, form("a"), "2026-01-01T02:00:00Z")).toBe(sent);
  expect(settle(sent, "a", { ok: false, refused: "x" }, "2026-01-01T03:00:00Z")[0]?.status).toBe("sent");
});

test("ready entries are listed oldest first, drafts and sent newest first", () => {
  let entries: Entry[] = finalize([], form("late"), "2026-01-02T00:00:00Z");
  entries = finalize(entries, form("early"), "2026-01-01T00:00:00Z");
  expect(listOf(entries, "ready").map((entry) => entry.id)).toEqual(["early", "late"]);
  entries = upsertDraft(upsertDraft([], form("old"), "2026-01-01T00:00:00Z"), form("new"), "2026-01-02T00:00:00Z");
  expect(listOf(entries, "draft").map((entry) => entry.id)).toEqual(["new", "old"]);
});

test("deleting removes only the chosen entries", () => {
  const entries = upsertDraft(upsertDraft([], form("a"), "2026-01-01T00:00:00Z"), form("b"), "2026-01-01T00:00:00Z");
  expect(remove(entries, ["a"]).map((entry) => entry.id)).toEqual(["b"]);
});

test("the Sent list keeps the newest entries only", () => {
  let entries: Entry[] = [];
  for (let i = 0; i < SENT_KEPT + 3; i++) {
    const id = `e${String(i).padStart(4, "0")}`;
    const at = `2026-01-01T00:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z`;
    entries = settle(finalize(entries, form(id), at), id, { ok: true }, at);
  }
  expect(counts(entries).sent).toBe(SENT_KEPT);
  expect(entries.some((entry) => entry.id === "e0000")).toBe(false);
});

test("only replies about the entry itself count as a refusal", () => {
  expect(refusalFor(400, "Bad answer")).toBe("Bad answer");
  expect(refusalFor(403, "")).toBe("The server did not accept this entry");
  expect(refusalFor(401, "Sign-in required")).toBeNull();
  expect(refusalFor(500, "boom")).toBeNull();
  expect(refusalFor(null, "")).toBeNull();
});

test("only no answer or a sign-in to confirm stops the rest; a server failure is that entry's alone", () => {
  expect(failureFor(null, "")).toEqual({ ok: false, refused: null });
  expect(failureFor(401, "Sign-in required")).toEqual({ ok: false, refused: null, lapsed: true });
  expect(failureFor(500, "Internal error")).toEqual({ ok: false, refused: null, stuck: SERVER_TROUBLE });
  expect(failureFor(403, "Not allowed")).toEqual({ ok: false, refused: "Not allowed" });
});

test("an entry the server failed on stays ready with a note, and the note clears once it is sent", () => {
  const ready = finalize([], form("a"), "2026-01-01T00:00:00Z");
  const stuck = settle(ready, "a", failureFor(500, "Internal error"), "2026-01-01T01:00:00Z");
  expect(counts(stuck)).toEqual({ draft: 0, ready: 1, sent: 0 });
  expect(stuck[0]?.stuck).toBe(SERVER_TROUBLE);
  expect(stuck[0]?.refused).toBeNull();
  const sent = settle(stuck, "a", { ok: true }, "2026-01-01T02:00:00Z");
  expect(sent[0]?.status).toBe("sent");
  expect(sent[0]?.stuck).toBeNull();
});

test("a draft that is finalized moves to Ready to send as one entry", () => {
  const draft = upsertDraft([], form("a"), "2026-01-01T00:00:00Z");
  expect(listOf(draft, "draft")).toHaveLength(1);
  const ready = finalize(draft, form("a"), "2026-01-01T00:10:00Z");
  expect(ready).toHaveLength(1);
  expect(listOf(ready, "draft")).toHaveLength(0);
  expect(listOf(ready, "ready")[0]?.id).toBe("a");
});

test("an entry keeps its pictures until it is sent, then lets them go", () => {
  const person = { id: "p", kind: "beneficiary" as const, title: "Amina", detail: null, formId: null };
  const ready = finalize([], person, "2026-01-01T00:00:00Z", { projectId: "x" }, [{ id: "photo-1" }]);
  expect(ready[0]?.photos).toEqual([{ id: "photo-1" }]);
  const failed = settle(ready, "p", { ok: false, refused: null }, "2026-01-01T01:00:00Z");
  expect(failed[0]?.photos).toEqual([{ id: "photo-1" }]);
  const sent = settle(failed, "p", { ok: true }, "2026-01-01T02:00:00Z");
  expect(sent[0]?.photos).toBeUndefined();
  expect(sent[0]?.note).toBeNull();
  const noted = settle(ready, "p", { ok: true, note: "Sent without its picture" }, "2026-01-01T02:00:00Z");
  expect(noted[0]?.status).toBe("sent");
  expect(noted[0]?.note).toBe("Sent without its picture");
  expect(finalize([], person, "2026-01-01T00:00:00Z", { projectId: "x" })[0]?.photos).toBeUndefined();
});
