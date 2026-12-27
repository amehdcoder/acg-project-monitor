// Blank forms on this phone. A form is filled in from the copy downloaded here, never from the network, so it
// opens without signal. Downloading and updating happen only when the person chooses them.
import { useSyncExternalStore } from "react";

import { getForm, type GetFormOutput } from "./api.gen";
import { withBlank, type BlankForm } from "./blank-core";
import { readJson, removeKeys, writeJson } from "./storage";
import { withTimeout } from "./timeout";

const INDEX = "blank:index";
const formKey = (id: string) => `blank:form:${id}`;

let blanks: BlankForm[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function loadBlankForms(): Promise<void> {
  loaded ??= readJson<BlankForm[]>(INDEX).then((saved) => {
    blanks = Array.isArray(saved) ? saved : [];
    notify();
  });
  return loaded;
}

export function resetBlankForms() {
  blanks = [];
  loaded = null;
  notify();
}

export function readBlankForm(id: string): Promise<GetFormOutput | null> {
  return readJson<GetFormOutput>(formKey(id));
}

/** Fetches the chosen forms, one at a time. Returns how many are now on the phone and how many could not be fetched. */
export async function downloadForms(ids: string[], onProgress?: (done: number) => void): Promise<{ downloaded: number; failed: number }> {
  await loadBlankForms();
  let downloaded = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      const form = await withTimeout(getForm({ id }), 30_000);
      if (!form.fillable || !(await writeJson(formKey(id), form))) {
        failed++;
        continue;
      }
      blanks = withBlank(blanks, {
        id: form.id,
        name: form.name,
        projectId: form.projectId,
        projectName: form.projectName,
        questionCount: form.questionCount,
        updatedAt: form.updatedAt,
        downloadedAt: new Date().toISOString(),
      });
      await writeJson(INDEX, blanks);
      notify();
      downloaded++;
    } catch {
      failed++;
    }
    onProgress?.(downloaded + failed);
  }
  return { downloaded, failed };
}

export async function deleteBlankForms(ids: string[]): Promise<void> {
  await loadBlankForms();
  const gone = new Set(ids);
  blanks = blanks.filter((blank) => !gone.has(blank.id));
  notify();
  await writeJson(INDEX, blanks);
  await removeKeys(ids.map(formKey));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  void loadBlankForms();
  return () => listeners.delete(listener);
};

export function useBlankForms(): BlankForm[] {
  return useSyncExternalStore(subscribe, () => blanks, () => blanks);
}
