// Entries on this phone: Drafts, Ready to send and Sent. A finished entry is saved here first and leaves Ready to
// send only once the server has it. Nothing is sent by itself: the person chooses what to send and when.
import { useSyncExternalStore } from "react";

import {
  ApiError,
  attachRecordPhotos,
  recordDocument,
  recordFollowUp,
  recordLivelihoodAssessment,
  recordLivelihoodVerification,
  recordPotentialCase,
  recordReferral,
  recordService,
  registerBeneficiary,
  registerCdd,
  setGraduationStep,
  startDocumentUpload,
  submitForm,
  submitKoboEntry,
  submitMicroplanEntry,
  submitSpecialEntry,
  sendDeviceEntry,
  uploadDevicePicture,
  uploadFormPicture,
  uploadRecordPhoto,
  uploadSpecialPhoto,
  type RecordFollowUpInput,
  type RecordLivelihoodAssessmentInput,
  type RecordLivelihoodVerificationInput,
  type RecordPotentialCaseInput,
  type RecordReferralInput,
  type RecordServiceInput,
  type RegisterBeneficiaryInput,
  type RegisterCddInput,
  type SetGraduationStepInput,
  type SubmitFormInput,
  type SubmitKoboEntryInput,
  type SubmitMicroplanEntryInput,
  type SubmitSpecialEntryInput,
} from "./api.gen";
import { failureFor, finalize, remove, settle, upsertDraft, type Entry, type NewEntry, type SendResult } from "./entries-core";
import { readBlankForm } from "./blank-forms";
import { deviceToken } from "./device";
import { isDeviceAccount } from "./device-core";
import { reviewFromPayload, reviewOf, type Review } from "./forms/overview";
import { withRepeats } from "./forms/repeats";
import type { Responses } from "./forms/skipLogic";
import { fileKept, forgetFiles, uploadFile } from "./files";
import { FILE_GONE, localFilesOf } from "./files-core";
import { forgetPhotos, readPhoto } from "./photos";
import { PHOTO_LEFT_OUT, photosToAttach, type LocalPhoto } from "./photos-core";
import { renewSignIn, serverReason } from "./renew";
import { refreshSaved } from "./saved";
import { localPhotosIn, PHOTO_GONE, withStoredPhotos } from "./special-core";
import { listKeys, readAll, readStored, removeKeys, storageAccount, writeAll, writeJson } from "./storage";
import { withTimeout } from "./timeout";

// Each entry is kept under its own name, so a failed write can touch one entry and never the others. Versions of
// the app before this kept every entry in one list; that list is moved over the first time it is read.
const OLD_INDEX = "entries:index";
const ROW = "entries:row:";
const rowKey = (id: string) => `${ROW}${id}`;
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

/** Whether the phone could read what it keeps. Shown on the home screen, so trouble is never mistaken for "nothing here". */
export interface EntriesHealth {
  /** The entries could not be read; nothing is shown and nothing is changed until they can be. */
  unread: boolean;
  /** Entries that are kept but can no longer be understood. They are left in place. */
  damaged: number;
}

let entries: Entry[] = [];
let health: EntriesHealth = { unread: false, damaged: 0 };
let loaded: Promise<boolean> | null = null;
/** Goes up when the account changes, so a read started for the previous account is never shown to the next. */
let generation = 0;
let queue: Promise<unknown> = Promise.resolve();
let changes: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const isEntry = (value: unknown): value is Entry => {
  const item = value as Partial<Entry> | null;
  return !!item && typeof item === "object" && typeof item.id === "string" && typeof item.kind === "string" && (item.status === "draft" || item.status === "ready" || item.status === "sent");
};

/** Everything kept for this account, or null when the phone could not read it. */
async function readEntries(): Promise<{ entries: Entry[]; damaged: number } | null> {
  const names = await listKeys(ROW);
  if (!names) return null;
  const rows = await readAll<unknown>(names);
  if (!rows) return null;
  const byId = new Map<string, Entry>();
  let damaged = rows.damaged.length;
  for (const value of rows.values.values()) {
    if (isEntry(value)) byId.set(value.id, value);
    else damaged++;
  }
  const old = await readStored<unknown>(OLD_INDEX);
  if (!old.ok && !old.damaged) return null;
  if (old.ok && Array.isArray(old.value)) {
    const missing = old.value.filter((item): item is Entry => isEntry(item) && !byId.has(item.id));
    const moved = await writeAll(missing.map((item) => [rowKey(item.id), item]));
    for (const item of missing) byId.set(item.id, item);
    // The old list goes only once every entry in it is kept on its own.
    if (moved) await removeKeys([OLD_INDEX]);
  } else if (!old.ok) damaged++;
  return { entries: [...byId.values()], damaged };
}

/** Resolves false when the entries could not be read. The next call tries again. */
export function loadEntries(): Promise<boolean> {
  const mine = generation;
  loaded ??= readEntries().then((found) => {
    if (mine !== generation) return false;
    if (!found) {
      loaded = null;
      if (!health.unread) {
        health = { unread: true, damaged: 0 };
        notify();
      }
      return false;
    }
    entries = found.entries;
    health = { unread: false, damaged: found.damaged };
    notify();
    return true;
  });
  return loaded;
}

/**
 * Changes the entries, one change at a time, keeping only the entries that changed. With `must`, a change the
 * phone could not keep is not made at all and resolves false, so the screen can say so while the answers are still
 * in front of the person. Without it (the server already has the entry) the list in memory moves on regardless.
 */
function change(make: (now: Entry[]) => Entry[], must: boolean): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const account = storageAccount();
    if (!(await loadEntries())) return false;
    const before = entries;
    const next = make(before);
    if (next === before) return true;
    const was = new Map(before.map((item) => [item.id, item]));
    const now = new Set(next.map((item) => item.id));
    const changed = next.filter((item) => was.get(item.id) !== item);
    const gone = before.filter((item) => !now.has(item.id)).map((item) => item.id);
    const kept = await writeAll(changed.map((item) => [rowKey(item.id), item]));
    // The account changed while this was being kept: what is in memory now belongs to someone else.
    if (storageAccount() !== account || entries !== before) return false;
    if (!kept && must) return false;
    entries = next;
    notify();
    if (gone.length) await removeKeys([...gone.map(rowKey), ...gone.map(bodyKey)]);
    return kept;
  };
  const next = changes.then(run, run);
  changes = next.catch(() => undefined);
  return next;
}

/** Forgets the lists in memory when the account changes; what is stored stays with the account that made it. */
export function resetEntries() {
  generation++;
  entries = [];
  health = { unread: false, damaged: 0 };
  loaded = null;
  notify();
}

/** The answers kept for an entry, or null when there are none. Rejects when the phone could not read them: an
 *  unread draft must never open as an empty form and then be saved over. */
export async function readEntryBody(id: string): Promise<EntryBody | null> {
  const stored = await readStored<EntryBody>(bodyKey(id));
  if (!stored.ok) throw new Error("The answers could not be read");
  return stored.value;
}

/** Keeps a form that is being filled in. Resolves false when the phone could not store it. */
export async function saveDraft(entry: NewEntry, body: { answers: Responses; step: number }): Promise<boolean> {
  if (!(await loadEntries())) return false;
  const existing = entries.find((item) => item.id === entry.id);
  // A late autosave after finalizing must not overwrite what is about to be sent.
  if (existing && existing.status !== "draft") return true;
  const stored = await writeJson(bodyKey(entry.id), { ...body, payload: null } satisfies EntryBody);
  if (!stored) return false;
  return change((now) => upsertDraft(now, entry, new Date().toISOString()), true);
}

/** Marks a filled-in form complete and keeps exactly what will be sent. Resolves false when it could not be stored. */
export async function finalizeForm(entry: NewEntry, body: EntryBody, photos: LocalPhoto[] = []): Promise<boolean> {
  if (!(await loadEntries())) return false;
  if (entries.find((item) => item.id === entry.id)?.status === "sent") return true;
  const stored = await writeJson(bodyKey(entry.id), body);
  if (!stored) return false;
  // The pictures are named on the entry too, so they are removed from the phone once it is sent or deleted.
  return change((now) => finalize(now, entry, new Date().toISOString(), null, photos), true);
}

/**
 * Once the server has an entry, the phone keeps only what is needed to read it again from Sent: no answers to
 * edit, nothing to send. A form finalized before this was kept is read from its form, when that is still here.
 */
async function keepForReading(entry: Entry): Promise<void> {
  let review: Review = [];
  try {
    if (entry.kind === "kobo") review = (await readEntryBody(entry.id))?.review ?? [];
    else if (entry.kind === "form" || entry.kind === "microplan" || entry.kind === "special") {
      const body = await readEntryBody(entry.id);
      if (body?.review) review = body.review;
      else if (body && entry.formId) {
        const form = await readBlankForm(entry.formId);
        if (form) review = reviewOf(withRepeats(form.groups, form.design, body.answers).groups, body.answers, "id");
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
 * A payload whose answers name their pictures, and the pictures to remove once the entry is sent. A picture a
 * question asks for is sent ahead of its entry (the server puts it in place, as the web app keeps it); sending it
 * again after a lost reply is safe, a picture keeps its own id. Null when a picture is no longer on this phone.
 */
async function withPictures(entryId: string, payload: Record<string, unknown>): Promise<{ ready: Record<string, unknown>; photos: LocalPhoto[] } | null> {
  const answers = payload["answers"];
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return { ready: payload, photos: [] };
  const found = localPhotosIn(answers as Record<string, unknown>);
  if (!found.length) return { ready: payload, photos: [] };
  const stored: Record<string, string> = {};
  for (const { key, photo } of found) {
    const image = await readPhoto(photo);
    if (!image) return null;
    const kept = await deliver(() => uploadFormPicture({ entryId, photoId: photo.id, image }), PHOTO_WAIT);
    stored[key] = kept.ref;
  }
  return { ready: { ...payload, answers: withStoredPhotos(answers as Record<string, unknown>, stored) }, photos: found.map((item) => item.photo) };
}

/** A file is far heavier than a picture: a short video on weak signal is given ten minutes. */
const FILE_WAIT = 600_000;

/**
 * Stores the files of a Documents record, then saves the record that names them. Each file keeps its own id, so
 * asking again after a lost reply stores nothing twice. No signal throws, so the entry stays ready.
 */
async function sendDocument(entry: Entry, payload: Record<string, unknown>): Promise<SendResult> {
  const files = localFilesOf(payload);
  const beneficiaryId = String(payload["beneficiaryId"] ?? "");
  if (!files.length || files.some((file) => !fileKept(file))) return { ok: false, refused: FILE_GONE };
  const attachments: { path: string; name: string; mime: string; size: number; capturedAt: string }[] = [];
  for (const file of files) {
    const place = await deliver(() => startDocumentUpload({ beneficiaryId, fileId: file.id, name: file.name, mime: file.mime, size: file.size }));
    if (place.uploadUrl) {
      const url = place.uploadUrl;
      const status = await withTimeout(uploadFile(file, url), FILE_WAIT);
      // Already there: the reply to an earlier attempt was lost.
      if (status === 413) return { ok: false, refused: `${file.name} is too large for the server to keep. Delete this entry and attach a smaller file.` };
      if (status !== 409 && (status < 200 || status >= 300)) return { ok: false, refused: null, stuck: `The server could not keep ${file.name} just now. It is still on this phone; try again later.` };
    }
    attachments.push({ path: place.path, name: file.name, mime: file.mime, size: file.size, capturedAt: file.capturedAt });
  }
  const { files: _files, ...rest } = payload;
  await deliver(() => recordDocument({ ...rest, attachments } as unknown as Parameters<typeof recordDocument>[0]));
  return { ok: true, note: null };
}


/**
 * Sends one entry from a phone that joined its project by code. Its pictures go first, each under its own id, and
 * the entry names them; the server keeps both under the project's collection account with this phone's name.
 */
async function sendFromDevice(entry: Entry): Promise<SendResult> {
  if (entry.kind !== "form" && entry.kind !== "microplan" && entry.kind !== "special") return { ok: false, refused: "This entry cannot be sent from a joined phone." };
  const kind = entry.kind;
  let body: EntryBody | null;
  try {
    body = await readEntryBody(entry.id);
  } catch {
    return { ok: false, refused: null, stuck: "This phone could not read this entry just now. It is kept here; try again." };
  }
  const payload = body?.payload;
  if (!payload) return { ok: false, refused: "The answers for this entry are no longer on this phone" };
  const token = await deviceToken();
  if (!token) return { ok: false, refused: "This phone is no longer joined to the project. Join it again with the project code; this entry is kept and can be sent then." };
  const answers = (payload["answers"] ?? {}) as Record<string, unknown>;
  const stored: Record<string, string> = {};
  for (const { key, photo } of localPhotosIn(answers)) {
    const image = await readPhoto(photo);
    if (!image) return { ok: false, refused: PHOTO_GONE };
    const kept = await withTimeout(uploadDevicePicture({ token, entryId: entry.id, photoId: photo.id, image }), PHOTO_WAIT);
    stored[key] = kept.ref;
  }
  const location = payload["location"] as SubmitFormInput["location"];
  await withTimeout(
    sendDeviceEntry({
      token,
      kind,
      formId: String(payload["formId"] ?? entry.formId ?? "microplan"),
      entryId: entry.id,
      answers: withStoredPhotos(answers, stored),
      completedAt: String(payload["completedAt"] ?? entry.finalizedAt ?? new Date().toISOString()),
      ...(location ? { location } : {}),
    }),
    PHOTO_WAIT,
  );
  return { ok: true, note: null };
}

/**
 * Sends one filled-in KoboToolbox form. Its pictures go first, each under its own id, and the record names them;
 * the server puts both into the Kobo form. Sending again after a lost reply is safe: Kobo keeps one record per entry.
 */
async function sendKobo(entry: Entry): Promise<SendResult> {
  let body: EntryBody | null;
  try {
    body = await readEntryBody(entry.id);
  } catch {
    return { ok: false, refused: null, stuck: "This phone could not read this entry just now. It is kept here; try again." };
  }
  const payload = body?.payload;
  if (!payload) return { ok: false, refused: "The answers for this entry are no longer on this phone" };
  for (const photo of entry.photos ?? []) {
    const image = await readPhoto(photo);
    if (!image) return { ok: false, refused: PHOTO_GONE };
    await deliver(() => uploadFormPicture({ entryId: entry.id, photoId: photo.id, image }), PHOTO_WAIT);
  }
  // KoboToolbox is given the record and its pictures in one go, so it is allowed the time a weak signal needs.
  await deliver(() => submitKoboEntry(payload as unknown as SubmitKoboEntryInput), 90_000);
  forgetPhotos(entry.photos);
  return { ok: true, note: null };
}

async function sendOne(entry: Entry): Promise<SendResult> {
  try {
    if (entry.kind === "kobo") {
      if (isDeviceAccount(storageAccount())) return { ok: false, refused: "This entry cannot be sent from a joined phone." };
      return await sendKobo(entry);
    }
    // A joined phone sends forms through the project's account-free intake; its Records entries go the same way
    // as a signed-in person's, with the access the server gives the phone for them.
    if (isDeviceAccount(storageAccount()) && (entry.kind === "form" || entry.kind === "microplan" || entry.kind === "special")) return await sendFromDevice(entry);
    let note: string | null = null;
    if (entry.kind === "form" || entry.kind === "microplan" || entry.kind === "special") {
      let body: EntryBody | null;
      try {
        body = await readEntryBody(entry.id);
      } catch {
        // Kept, but not readable just now: it stays ready and the entries after it are still sent.
        return { ok: false, refused: null, stuck: "This phone could not read this entry just now. It is kept here; try again." };
      }
      const payload = body?.payload;
      if (!payload) return { ok: false, refused: "The answers for this entry are no longer on this phone" };
      if (entry.kind === "form") {
        const pictured = await withPictures(entry.id, payload);
        if (!pictured) return { ok: false, refused: PHOTO_GONE };
        await deliver(() => submitForm(pictured.ready as unknown as SubmitFormInput));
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
        const pictured = await withPictures(entry.id, payload);
        if (!pictured) return { ok: false, refused: PHOTO_GONE };
        await deliver(() => submitMicroplanEntry(pictured.ready as unknown as SubmitMicroplanEntryInput));
      }
    } else if (!entry.payload) {
      return { ok: false, refused: "The details for this entry are no longer on this phone" };
    } else if (entry.kind === "beneficiary") {
      // A registration question that asks for a picture is sent with the answers; the patient photograph follows.
      const pictured = await withPictures(entry.id, entry.payload);
      if (!pictured) return { ok: false, refused: PHOTO_GONE };
      await deliver(() => registerBeneficiary(pictured.ready as unknown as RegisterBeneficiaryInput));
      note = await sendPhotos(entry);
      // Keep the question pictures too if the patient photograph needs another attempt.
      forgetPhotos(pictured.photos);
    } else if (entry.kind === "document") {
      return await sendDocument(entry, entry.payload);
    } else if (entry.kind === "cdd") {
      const payload = entry.payload;
      await deliver(() => registerCdd(payload as unknown as RegisterCddInput));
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
      const pictured = await withPictures(entry.id, entry.payload);
      if (!pictured) return { ok: false, refused: PHOTO_GONE };
      await deliver(() => recordService(pictured.ready as unknown as RecordServiceInput));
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
    const summary: SendSummary = { sent: 0, waiting: 0, refused: 0, failed: 0, lapsed: false };
    const account = storageAccount();
    if (!(await loadEntries())) return summary;
    const chosen = new Set(ids);
    const list = entries.filter((item) => item.status === "ready" && chosen.has(item.id)).sort((a, b) => (a.finalizedAt ?? "").localeCompare(b.finalizedAt ?? ""));
    let offline = false;
    for (const entry of list) {
      // Without signal, or with a sign-in to confirm, the rest would fail the same way; they stay ready.
      if (offline) {
        summary.waiting++;
        continue;
      }
      // Someone else signed in while this was running: their phone, their entries.
      if (storageAccount() !== account) break;
      const result = await sendOne(entry);
      if (storageAccount() !== account) break;
      // Should the phone fail to note this, the entry is simply sent again later; the server keeps one copy.
      await change((now) => settle(now, entry.id, result, new Date().toISOString()), false);
      if (result.ok) {
        summary.sent++;
        forgetPhotos(entry.photos);
        forgetFiles(localFilesOf(entry.payload));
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

export const NOT_KEPT = "This phone could not keep this entry, and it could not be sent. Stay on this page, free some space on the phone or find signal, then save again.";

/**
 * Keeps a registration or a service as ready and tries to send it once, there and then. Resolves true when the
 * server has it and false when it waits in Ready to send. Resolves null when the phone could not keep it and it
 * could not be sent either: the screen must stay open and say so, the entry exists only while the app is open.
 */
export async function saveAndSendNow(entry: NewEntry, payload: Record<string, unknown>, photos: LocalPhoto[] = []): Promise<boolean | null> {
  // Every record entry names its project in what it sends; the entry is filed under that project on the phone.
  const project = entry.projectId ?? (typeof payload["projectId"] === "string" ? payload["projectId"] : null);
  const kept = await change((now) => finalize(now, { ...entry, projectId: project }, new Date().toISOString(), payload, photos), false);
  const summary = await sendEntries([entry.id]);
  if (summary.sent === 1) return true;
  return kept ? false : null;
}

/** Removes entries the person chose to delete, with their answers and pictures. Resolves false when it could not. */
export async function deleteEntries(ids: string[]): Promise<boolean> {
  if (!(await loadEntries())) return false;
  const gone = new Set(ids);
  const chosen = entries.filter((item) => gone.has(item.id));
  // A draft's pictures are named only in its answers.
  const drafts: LocalPhoto[] = [];
  for (const entry of chosen) {
    if (entry.status !== "draft") continue;
    const body = await readEntryBody(entry.id).catch(() => null);
    if (body) drafts.push(...localPhotosIn(body.answers as Record<string, unknown>).map((item) => item.photo));
  }
  const done = await change((now) => remove(now, ids), false);
  if (!done && entries.some((item) => gone.has(item.id))) return false;
  for (const entry of chosen) {
    forgetPhotos(entry.photos);
    forgetFiles(localFilesOf(entry.payload));
  }
  forgetPhotos(drafts);
  return true;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  void loadEntries();
  return () => listeners.delete(listener);
};

export function useEntries(): Entry[] {
  return useSyncExternalStore(subscribe, () => entries, () => entries);
}

export function useEntriesHealth(): EntriesHealth {
  return useSyncExternalStore(subscribe, () => health, () => health);
}
