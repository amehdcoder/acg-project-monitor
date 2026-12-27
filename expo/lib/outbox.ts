// Entries waiting to send. Every completed form, registration and service is saved here first and removed only
// once the server has it, so nothing is lost when there is no signal.
import { useSyncExternalStore } from "react";

import { ApiError, recordService, registerBeneficiary, submitForm, type RecordServiceInput, type RegisterBeneficiaryInput, type SubmitFormInput } from "./api.gen";
import { add, refusalFor, sendable, settle, type OutboxItem, type OutboxKind, type SendResult } from "./outbox-core";
import { readJson, writeJson } from "./storage";

const KEY = "outbox:items";

let items: OutboxItem[] = [];
let loaded: Promise<void> | null = null;
let sending: Promise<number> | null = null;
const listeners = new Set<() => void>();

function publish(next: OutboxItem[]) {
  items = next;
  void writeJson(KEY, next);
  listeners.forEach((listener) => listener());
}

export function loadOutbox(): Promise<void> {
  loaded ??= readJson<OutboxItem[]>(KEY).then((saved) => {
    if (Array.isArray(saved) && saved.length) {
      items = saved;
      listeners.forEach((listener) => listener());
    }
  });
  return loaded;
}

/** Forgets the waiting list in memory after sign-out; the stored copy is cleared with the account's other data. */
export function resetOutbox() {
  items = [];
  loaded = null;
  listeners.forEach((listener) => listener());
}

async function send(item: OutboxItem): Promise<SendResult> {
  try {
    if (item.kind === "form") await submitForm(item.payload as unknown as SubmitFormInput);
    else if (item.kind === "beneficiary") await registerBeneficiary(item.payload as unknown as RegisterBeneficiaryInput);
    else await recordService(item.payload as unknown as RecordServiceInput);
    return { ok: true };
  } catch (error) {
    const status = error instanceof ApiError ? error.status : null;
    return { ok: false, refused: refusalFor(status, error instanceof ApiError ? error.message : "") };
  }
}

/** Sends everything that can be sent, one at a time and oldest first. Returns how many were sent. */
export function flushOutbox(): Promise<number> {
  sending ??= (async () => {
    await loadOutbox();
    let sent = 0;
    for (const item of sendable(items)) {
      const result = await send(item);
      publish(settle(items, item.id, result));
      if (result.ok) sent++;
      // Without signal the rest would fail the same way; they wait for the next try.
      else if (result.refused === null) break;
    }
    return sent;
  })().finally(() => {
    sending = null;
  });
  return sending;
}

/** Saves an entry on the phone, then tries to send it. Resolves true when the server has it. */
export async function saveAndSend(entry: { id: string; kind: OutboxKind; title: string; payload: Record<string, unknown> }): Promise<boolean> {
  await loadOutbox();
  publish(add(items, { ...entry, createdAt: new Date().toISOString() }));
  await flushOutbox();
  return !items.some((item) => item.id === entry.id);
}

/** Lets the person send a refused entry again, for example after an administrator has given them access. */
export async function retryRefused(): Promise<number> {
  await loadOutbox();
  publish(items.map((item) => ({ ...item, refused: null })));
  return flushOutbox();
}

/** Takes one entry off the waiting list and returns it, so the removal can be undone. */
export function removeFromOutbox(id: string): OutboxItem | null {
  const found = items.find((item) => item.id === id) ?? null;
  if (found) publish(items.filter((item) => item.id !== id));
  return found;
}

export function restoreToOutbox(item: OutboxItem) {
  if (!items.some((existing) => existing.id === item.id)) publish([...items, item]);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(subscribe, () => items, () => items);
}
