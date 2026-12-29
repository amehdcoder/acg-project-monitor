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
mock.module("./storage", () => ({
  readJson: async (key: string) => saved.get(key) ?? null,
  writeJson: async (key: string, value: unknown) => { saved.set(key, value); return true; },
  removeKeys: async (keys: string[]) => { keys.forEach((key) => saved.delete(key)); },
}));
mock.module("./photos", () => ({
  readPhoto: async (photo: LocalPhoto) => pictures.has(photo.id) ? "jpeg" : null,
  forgetPhotos: (photos?: LocalPhoto[]) => { photos?.forEach((photo) => pictures.delete(photo.id)); },
}));
mock.module("./blank-forms", () => ({ readBlankForm: async () => null }));
mock.module("./renew", () => ({ renewSignIn: async () => false, serverReason: (error: Error) => error.message }));
mock.module("./saved", () => ({ refreshSaved: async () => undefined }));

const { resetEntries, saveAndSendNow, sendEntries } = await import("./entries");

test("registration retains all pictures through an interrupted upload and retries the same person", async () => {
  resetEntries();
  const entry = { id: "same-person", kind: "beneficiary" as const, title: "Patient", detail: null, formId: null };
  const payload = { id: entry.id, projectId: "project", answers: { evidence: { id: "question-picture" } } };
  const sent = await saveAndSendNow(entry, payload, [{ id: "patient-picture" }]);
  expect(sent).toBe(false);
  expect((saved.get("entries:index") as Entry[])[0]?.status).toBe("ready");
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
  expect((saved.get("entries:index") as Entry[])[0]?.status).toBe("sent");
  expect(pictures.size).toBe(0);
});