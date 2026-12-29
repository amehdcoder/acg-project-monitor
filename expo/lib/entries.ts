// Entries on this phone: Drafts, Ready to send and Sent. A finished entry is saved here first and leaves Ready to
// send only once the server has it. Nothing is sent by itself: the person chooses what to send and when.
import { useSyncExternalStore } from "react";

import {
  ApiError,
  attachRecordPhotos,
  recordFollowUp,
  recordLivelihoodAssessment,
  recordLivelihoodVerification,
  recordPotentialCase,
  recordReferral,
  recordService,
  registerBeneficiary,
  setGraduationStep,
  submitForm,
  submitMicroplanEntry,
  submitSpecialEntry,
  uploadRecordPhoto,
  uploadSpecialPhoto,
  type RecordFollowUpInput,
  type RecordLivelihoodAssessmentInput,
  type RecordLivelihoodVerificationInput,
  type RecordPotentialCaseInput,
  type RecordReferralInput,
  type RecordServiceInput,
  type RegisterBeneficiaryInput,
  type SetGraduationStepInput,
  type SubmitFormInput,
  type SubmitMicroplanEntryInput,
  type SubmitSpecialEntryInput,
} from "./api.gen";
import { failureFor, finalize, remove, settle, upsertDraft, type Entry, type NewEntry, type SendResult } from "./entries-core";
import { readBlankForm } from "./blank-forms";
import { reviewFromPayload, reviewOf, type Review } from "./forms/overview";
import type { Responses } from "./forms/skipLogic";
import { forgetPhotos, readPhoto } from "./photos";
import { PHOTO_LEFT_OUT, photosToAttach, type LocalPhoto } from "./photos-core";
import { renewSignIn, serverReason } from "./renew";
import { refreshSaved } from "./saved";
import { localPhotosIn, PHOTO_GONE, withStoredPhotos } from "./special-core";
import { readJson, removeKeys, writeJson } from "./storage";
import { withTimeout } from "./timeout";

const INDEX = "entries:index";
const bodyKey = (id: string) => `entry:${id}`;

/** A form's answers, where the person stopped, and once finalized exactly what is sent. */
export interface EntryBody {
  answers: Responses;
  step: number;
  payload: Record<string, unknown> | null;
  /** The entry as rows to read. It stays after sending, so a sent entry can still be opened. */
  review?: Review | undefined;
}

export interface SendSummary {
  sent: number;
  /** Still ready: there was no connection, or the server asked to try later. */
  waiting: number;
  /** The server refused the entry itself. */
  refused: number;
  /** The server was reached but failed on the entry; it is still ready. */
  failed: number;
  /** True when nothing more could be sent because this phone's sign-in needs confirming. */
  lapsed: boolean;
}

let entries: Entry[] = [];
let loaded: Promise<void> | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

async function publish(next: Entry[]): Promise<boolean> {
  if (next === entries) return true;
  const gone = entries.filter((item) => !next.some((kept) => kept.id === item.id)).map((item) => bodyKey(item.id));
  entries = next;
  notify();
  const kept = await writeJson(INDEX, next);
  if (gone.length) await removeKeys(gone);
  return kept;
}

export function loadEntries(): Promise<void> {
  loaded ??= readJson<Entry[]>(INDEX).then((saved) => {
    entries = Array.isArray(saved) ? saved : [];
    notify();
  });
  return loaded;
}

/** Forgets the lists in memory when the account changes; what is stored stays with the account that made it. */
export function resetEntries() {
  entries = [];
  loaded = null;
  notify();
}

export function readEntryBody(id: string): Promise<EntryBody | null> {
  return readJson<EntryBody>(bodyKey(id));
}

/** Keeps a form that is being filled in. Resolves false when the phone could not store it. */
export async function saveDraft(entry: NewEntry, body: { answers: Responses; step: number }): Promise<boolean> {
  await loadEntries();
  const existing = entries.find((item) => item.id === entry.id);
  // A late autosave after finalizing must not overwrite what is about to be sent.
  if (existing && existing.status !== "draft") return true;
  const stored = await writeJson(bodyKey(entry.id), { ...body, payload: null } satisfies EntryBody);
  if (!stored) return false;
  return publish(upsertDraft(entries, entry, new Date().toISOString()));
}

/** Marks a filled-in form complete and keeps exactly what will be sent. Resolves false when it could not be stored. */
export async function finalizeForm(entry: NewEntry, body: EntryBody, photos: LocalPhoto[] = []): Promise<boolean> {
  await loadEntries();
  const stored = await writeJson(bodyKey(entry.id), body);
  if (!stored) return false;
  // The pictures are named on the entry too, so they are removed from the phone once it is sent or deleted.
  return publish(finalize(entries, entry, new Date().toISOString(), null, photos));
}

/**
 * Once the server has an entry, the phone keeps only what is needed to read it again from Sent: no answers to
 * edit, nothing to send. A form finalized before this was kept is read from its form, when that is still here.
 */
async function keepForReading(entry: Entry): Promise<void> {
  let review: Review = [];
  try {
    if (entry.kind === "form" || entry.kind === "microplan" || entry.kind === "special") {
      const body = await readEntryBody(entry.id);
      if (body?.review) review = body.review;
      else if (body && entry.formId) {
        const form = await readBlankForm(entry.formId);
        if (form) review = reviewOf(form.groups, body.answers, "id");
      }
    } else if (entry.payload) review = reviewFromPayload(entry.payload);
  } catch {
    review = [];
  }
  if (review.length) await writeJson(bodyKey(entry.id), { answers: {}, step: 0, payload: null, review } satisfies EntryBody);
  else await removeKeys([bodyKey(entry.id)]);
}

/** One call to the server. A sign-in the server no longer accepts is renewed once and the call tried again. */
async function deliver<T>(call: () => Promise<T>, ms?: number): Promise<T> {
  try {
    return await withTimeout(call(), ms);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !(await renewSignIn())) throw error;
    return await withTimeout(call(), ms);
  }
}

/** A picture is far heavier than answers, so it is given longer to arrive on weak signal. */
const PHOTO_WAIT = 60_000;

const leftOut = (error: unknown): boolean => error instanceof ApiError && (error.status === 400 || error.status === 403 || error.status === 404 || error.status === 413);

/**
 * Stores an entry's pictures and names them on its record, once the record itself is on the server: the storage
 * rules look the record up. Doing it again after a lost reply is safe. No signal or a busy server throws, so the
 * entry stays ready and is finished on the next send. A picture the server will not keep is left out, and the
 * note returned says so: the record itself is never held back by its picture.
 */
async function sendPhotos(entry: Entry): Promise<string | null> {
  const projectId = entry.payload?.["projectId"];
  if (!entry.photos?.length || typeof projectId !== "string") return null;
  const paths: string[] = [];
  let missed = false;
  for (const photo of entry.photos) {
    const image = await readPhoto(photo);
    if (!image) {
      missed = true;
      continue;
    }
    try {
      const stored = await deliver(() => uploadRecordPhoto({ projectId, recordId: entry.id, photoId: photo.id, image }), PHOTO_WAIT);
      paths.push(stored.path);
    } catch (error) {
      if (!leftOut(error)) throw error;
      missed = true;
    }
  }
  const attach = photosToAttach(entry.kind, paths);
  if (attach) {
    try {
      await deliver(() => attachRecordPhotos({ projectId, recordId: entry.id, ...attach }));
    } catch (error) {
      if (!leftOut(error)) throw error;
      missed = true;
    }
  }
  return missed ? PHOTO_LEFT_OUT : null;
}

/**
 * Answers with each picture as the image itself, the way the web app keeps the pictures of a form: null when a
 * picture is no longer on this phone.
 */
async function withInlinePhotos(answers: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const found = localPhotosIn(answers);
  if (!found.length) return answers;
  const out = { ...answers };
  for (const { key, photo } of found) {
    const image = await readPhoto(photo);
    if (!image) return null;
    out[key] = `data:image/jpeg;base64,${image}`;
  }
  return out;
}

/** A payload whose answers carry their pictures, how long to wait for it, and the pictures to remove once sent. */
async function withPictures(payload: Record<string, unknown>): Promise<{ ready: Record<string, unknown>; wait: number | undefined; photos: LocalPhoto[] } | null> {
  const answers = payload["answers"];
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return { ready: payload, wait: undefined, photos: [] };
  const photos = localPhotosIn(answers as Record<string, unknown>).map((item) => item.photo);
  if (!photos.length) return { ready: payload, wait: undefined, photos };
  const inline = await withInlinePhotos(answers as Record<string, unknown>);
  return inline ? { ready: { ...payload, answers: inline }, wait: PHOTO_WAIT, photos } : null;
}

async function sendOne(entry: Entry): Promise<SendResult> {
  try {
    let note: string | null = null;
    if (entry.kind === "form" || entry.kind === "microplan" || entry.kind === "special") {
      const body = await readEntryBody(entry.id);
      const payload = body?.payload;
      if (!payload) return { ok: false, refused: "The answers for this entry are no longer on this phone" };
      if (entry.kind === "form") {
        const pictured = await withPictures(payload);
        if (!pictured) return { ok: false, refused: PHOTO_GONE };
        await deliver(() => submitForm(pictured.ready as unknown as SubmitFormInput), pictured.wait);
      }
      else if (entry.kind === "special") {
        // A special form names its pictures in what it saves, so each one is stored first. Storing it again after a
        // lost reply is safe: a picture keeps its own id.
        const formId = String(payload["formId"] ?? "");
        const answers = (payload["answers"] ?? {}) as Record<string, unknown>;
        const stored: Record<string, string> = {};
        for (const { key, photo } of localPhotosIn(answers)) {
          const image = await readPhoto(photo);
          if (!image) return { ok: false, refused: PHOTO_GONE };
          const kept = await deliver(() => uploadSpecialPhoto({ formId, entryId: entry.id, photoId: photo.id, image }), PHOTO_WAIT);
          stored[key] = kept.path;
        }
        const ready = { ...payload, answers: withStoredPhotos(answers, stored) };
        await deliver(() => submitSpecialEntry(ready as unknown as SubmitSpecialEntryInput));
      } else {
        const pictured = await withPictures(payload);
        if (!pictured) return { ok: false, refused: PHOTO_GONE };
        await deliver(() => submitMicroplanEntry(pictured.ready as unknown as SubmitMicroplanEntryInput), pictured.wait);
      }
    } else if (!entry.payload) {
      return { ok: false, refused: "The details for this entry are no longer on this phone" };
    } else if (entry.kind === "beneficiary") {
      // A registration question that asks for a picture is sent with the answers; the patient photograph follows.
      const pictured = await withPictures(entry.payload);
      if (!pictured) return { ok: false, refused: PHOTO_GONE };
      await deliver(() => registerBeneficiary(pictured.ready as unknown as RegisterBeneficiaryInput), pictured.wait);
      forgetPhotos(pictured.photos);
      note = await sendPhotos(entry);
    } else if (entry.kind === "followup") {
      const payload = entry.payload;
      await deliver(() => recordFollowUp(payload as unknown as RecordFollowUpInput));
    } else if (entry.kind === "referral") {
      const payload = entry.payload;
      await deliver(() => recordReferral(payload as unknown as RecordReferralInput));
    } else if (entry.kind === "assessment") {
      const payload = entry.payload;
      await deliver(() => recordLivelihoodAssessment(payload as unknown as RecordLivelihoodAssessmentInput));
    } else if (entry.kind === "verification") {
      const payload = entry.payload;
      await deliver(() => recordLivelihoodVerification(payload as unknown as RecordLivelihoodVerificationInput));
    } else if (entry.kind === "step") {
      const payload = entry.payload;
      await deliver(() => setGraduationStep(payload as unknown as SetGraduationStepInput));
    } else if (entry.kind === "casesearch") {
      const payload = entry.payload;
      await deliver(() => recordPotentialCase(payload as unknown as RecordPotentialCaseInput));
      note = await sendPhotos(entry);
    } else {
      const pictured = await withPictures(entry.payload);
      if (!pictured) return { ok: false, refused: PHOTO_GONE };
      await deliver(() => recordService(pictured.ready as unknown as RecordServiceInput), pictured.wait);
      forgetPhotos(pictured.photos);
    }
    return { ok: true, note };
  } catch (error) {
    // A call that timed out may still arrive; sending the same entry again later is safe, it carries the same id.
    return failureFor(error instanceof ApiError ? error.status : null, serverReason(error));
  }
}

/** Sends the chosen ready entries, one at a time and oldest first. Runs only when the person asks. */
export function sendEntries(ids: string[]): Promise<SendSummary> {
  const run = async (): Promise<SendSummary> => {
    await loadEntries();
    const summary: SendSummary = { sent: 0, waiting: 0, refused: 0, failed: 0, lapsed: false };
    const chosen = new Set(ids);
    const list = entries.filter((item) => item.status === "ready" && chosen.has(item.id)).sort((a, b) => (a.finalizedAt ?? "").localeCompare(b.finalizedAt ?? ""));
    let offline = false;
    for (const entry of list) {
      // Without signal, or with a sign-in to confirm, the rest would fail the same way; they stay ready.
      if (offline) {
        summary.waiting++;
        continue;
      }
      const result = await sendOne(entry);
      await publish(settle(entries, entry.id, result, new Date().toISOString()));
      if (result.ok) {
        summary.sent++;
        forgetPhotos(entry.photos);
        // The answers are on the server; the phone keeps a copy to read from Sent, not to change.
        await keepForReading(entry);
      } else if (result.refused !== null) summary.refused++;
      // The server answered and failed on this one: the entries after it are still tried.
      else if (result.stuck) summary.failed++;
      else {
        summary.waiting++;
        offline = true;
        if (result.lapsed) summary.lapsed = true;
      }
    }
    // What was just sent changes the lists on screen (a follow-up done, a person registered): read them again.
    if (summary.sent) void refreshSaved();
    return summary;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * Keeps a registration or a service as ready and tries to send it once, there and then. Resolves true when the
 * server has it; otherwise it waits in Ready to send.
 */
export async function saveAndSendNow(entry: NewEntry, payload: Record<string, unknown>, photos: LocalPhoto[] = []): Promise<boolean> {
  await loadEntries();
  // Every record entry names its project in what it sends; the entry is filed under that project on the phone.
  const project = entry.projectId ?? (typeof payload["projectId"] === "string" ? payload["projectId"] : null);
  await publish(finalize(entries, { ...entry, projectId: project }, new Date().toISOString(), payload, photos));
  const summary = await sendEntries([entry.id]);
  return summary.sent === 1;
}

export async function deleteEntries(ids: string[]): Promise<void> {
  await loadEntries();
  const gone = new Set(ids);
  for (const entry of entries) if (gone.has(entry.id)) forgetPhotos(entry.photos);
  await publish(remove(entries, ids));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  void loadEntries();
  return () => listeners.delete(listener);
};

export function useEntries(): Entry[] {
  return useSyncExternalStore(subscribe, () => entries, () => entries);
}
