import { expect, mock, test } from "bun:test";

import type { Entry } from "./entries-core";
import type { LocalPhoto } from "./photos-core";

// Exercise the real send queue without touching a device, account or live record.
const saved = new Map<string, unknown>();
const pictures = new Set(["question-picture", "patient-picture"]);
const registrations = new Set<string>();
const registeredIds: string[] = [];
const questionUploads: string[] = [];
const attachedIds: string[] = [];
let interrupt = true;
const unused = async () => ({});

mock.module("./api.gen", () => ({
  ApiError: class extends Error { status = 500; },
  registerBeneficiary: async (input: { id: string }) => {
    registeredIds.push(input.id);
    registrations.add(input.id);
    return {};
  },
  uploadFormPicture: async (input: { photoId: string }) => {
    questionUploads.push(input.photoId);
    return { ref: `picture:${input.photoId}` };
  },
  uploadRecordPhoto: async () => {
    if (interrupt) throw new Error("Connection lost after registration");
    return { path: "project/patient/picture.jpg" };
  },
  attachRecordPhotos: async (input: { recordId: string }) => { attachedIds.push(input.recordId); },
  recordFollowUp: unused, recordLivelihoodAssessment: unused, recordLivelihoodVerification: unused,
  recordPotentialCase: unused, recordReferral: unused, recordService: unused, setGraduationStep: unused,
  submitForm: unused, submitMicroplanEntry: unused, submitSpecialEntry: unused, uploadSpecialPhoto: unused,
}));
// The phone's store, with switches for the ways it can let the app down.
let unreadable = false;
let full = false;
mock.module("./storage", () => ({
  storageAccount: () => "someone",
  readJson: async (key: string) => saved.get(key) ?? null,
  readStored: async (key: string) => (unreadable ? { ok: false, damaged: false } : { ok: true, value: saved.get(key) ?? null }),
  listKeys: async (prefix: string) => (unreadable ? null : [...saved.keys()].filter((key) => key.startsWith(prefix))),
  readAll: async (keys: string[]) => {
    if (unreadable) return null;
    const values = new Map<string, unknown>();
    const damaged: string[] = [];
    for (const key of keys) {
      if (saved.get(key) === "damaged") damaged.push(key);
      else if (saved.has(key)) values.set(key, saved.get(key));
    }
    return { values, damaged };
  },
  writeJson: async (key: string, value: unknown) => {
    if (full) return false;
    saved.set(key, value);
    return true;
  },
  writeAll: async (pairs: [string, unknown][]) => {
    if (full) return false;
    pairs.forEach(([key, value]) => saved.set(key, value));
    return true;
  },
  removeKeys: async (keys: string[]) => { keys.forEach((key) => saved.delete(key)); },
}));
mock.module("./photos", () => ({
  readPhoto: async (photo: LocalPhoto) => pictures.has(photo.id) ? "jpeg" : null,
  forgetPhotos: (photos?: LocalPhoto[]) => { photos?.forEach((photo) => pictures.delete(photo.id)); },
}));
mock.module("./blank-forms", () => ({ readBlankForm: async () => null }));
mock.module("./renew", () => ({ renewSignIn: async () => false, serverReason: (error: Error) => error.message }));
mock.module("./saved", () => ({ refreshSaved: async () => undefined }));

const { deleteEntries, finalizeForm, loadEntries, resetEntries, saveAndSendNow, saveDraft, sendEntries } = await import("./entries");
const row = (id: string) => saved.get(`entries:row:${id}`) as Entry | undefined;

test("registration retains all pictures through an interrupted upload and retries the same person", async () => {
  resetEntries();
  const entry = { id: "same-person", kind: "beneficiary" as const, title: "Patient", detail: null, formId: null };
  const payload = { id: entry.id, projectId: "project", answers: { evidence: { id: "question-picture" } } };
  const sent = await saveAndSendNow(entry, payload, [{ id: "patient-picture" }]);
  expect(sent).toBe(false);
  expect(row(entry.id)?.status).toBe("ready");
  expect(pictures.has("question-picture")).toBe(true);
  expect(pictures.has("patient-picture")).toBe(true);
  expect(attachedIds).toEqual([]);

  interrupt = false;
  const retry = await sendEntries([entry.id]);
  expect(retry).toEqual({ sent: 1, waiting: 0, refused: 0, failed: 0, lapsed: false });
  expect(registeredIds).toEqual([entry.id, entry.id]);
  expect(registrations.size).toBe(1);
  expect(questionUploads).toEqual(["question-picture", "question-picture"]);
  expect(attachedIds).toEqual([entry.id]);
  expect(row(entry.id)?.status).toBe("sent");
  expect(pictures.size).toBe(0);
});
const draft = (id: string) => ({ id, kind: "form" as const, title: "Form", detail: null, formId: "form" });
const old = (id: string): Entry => ({ ...draft(id), status: "ready", createdAt: "2026-01-01", updatedAt: "2026-01-01", finalizedAt: "2026-01-01", sentAt: null, attempts: 0, refused: null, payload: null });

test("a list the phone could not read is never taken for an empty one and saved over", async () => {
  saved.clear();
  saved.set("entries:index", [old("kept-1"), old("kept-2")]);
  resetEntries();
  unreadable = true;
  expect(await loadEntries()).toBe(false);
  // Nothing may be saved while the list is unread: the answers stay on screen and the person is told.
  expect(await saveDraft(draft("new"), { answers: { a: 1 }, step: 0 })).toBe(false);
  expect((saved.get("entries:index") as Entry[]).map((item) => item.id)).toEqual(["kept-1", "kept-2"]);

  unreadable = false;
  expect(await loadEntries()).toBe(true);
  // The entries from the older single list are now each kept on their own, and the old list is gone.
  expect(row("kept-1")?.status).toBe("ready");
  expect(row("kept-2")?.status).toBe("ready");
  expect(saved.has("entries:index")).toBe(false);
  expect(await saveDraft(draft("new"), { answers: { a: 1 }, step: 0 })).toBe(true);
  expect(row("kept-1")?.status).toBe("ready");
  expect(row("new")?.status).toBe("draft");
});

test("one damaged entry does not take the others with it", async () => {
  saved.clear();
  saved.set("entries:row:good", old("good"));
  saved.set("entries:row:bad", "damaged");
  resetEntries();
  expect(await loadEntries()).toBe(true);
  expect(await saveDraft(draft("later"), { answers: {}, step: 0 })).toBe(true);
  expect(row("good")?.status).toBe("ready");
  // Left where it is, never overwritten or removed.
  expect(saved.get("entries:row:bad")).toBe("damaged");
});

test("an entry the phone could not keep is reported, not counted as saved", async () => {
  saved.clear();
  resetEntries();
  expect(await saveDraft(draft("d"), { answers: { a: 1 }, step: 0 })).toBe(true);
  full = true;
  expect(await finalizeForm(draft("d"), { answers: { a: 1 }, step: 0, payload: { formId: "form" } })).toBe(false);
  expect(row("d")?.status).toBe("draft");
  // A record that is neither kept nor sent: the screen must stay open.
  interrupt = true;
  pictures.add("gone");
  const lost = await saveAndSendNow({ id: "p2", kind: "casesearch", title: "Case", detail: null, formId: null }, { id: "p2", projectId: "project" }, [{ id: "gone" }]);
  expect(lost).toBe(null);
  // Saved again once there is room, under the same id.
  full = false;
  const kept = await saveAndSendNow({ id: "p2", kind: "casesearch", title: "Case", detail: null, formId: null }, { id: "p2", projectId: "project" }, [{ id: "gone" }]);
  expect(kept).toBe(false);
  expect(row("p2")?.status).toBe("ready");
});

test("deleting entries removes only the chosen ones", async () => {
  saved.clear();
  saved.set("entries:row:a", old("a"));
  saved.set("entries:row:b", old("b"));
  saved.set("entry:a", { answers: {}, step: 0, payload: {} });
  resetEntries();
  expect(await deleteEntries(["a"])).toBe(true);
  expect(saved.has("entries:row:a")).toBe(false);
  expect(saved.has("entry:a")).toBe(false);
  expect(row("b")?.status).toBe("ready");
});
