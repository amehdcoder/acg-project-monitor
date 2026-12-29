// Blank forms on this phone. A form is filled in from the copy downloaded here, never from the network, so it
// opens without signal. Downloading and updating happen only when the person chooses them.
import { useSyncExternalStore } from "react";

import { getForm, getMicroplanForm, getSpecialForm, type GetFormOutput, type GetMicroplanFormOutput } from "./api.gen";
import { withBlank, type BlankForm } from "./blank-core";
import { isMicroplanId, microplanBlankId, withPlaces } from "./microplan-core";
import { isSpecialId } from "./special-core";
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

/** The Geo Microplanning form is kept with its places; they become the State, LGA and Ward choices when it opens. */
function fillable(saved: GetMicroplanFormOutput): GetFormOutput {
  return {
    id: microplanBlankId(saved.projectId),
    name: saved.name,
    description: null,
    projectId: saved.projectId,
    projectName: saved.projectName,
    questionCount: saved.questionCount,
    fillable: true,
    requireLocation: false,
    theme: null,
    updatedAt: saved.updatedAt,
    groups: withPlaces(saved.groups, saved.places),
  };
}

export async function readBlankForm(id: string): Promise<GetFormOutput | null> {
  if (!isMicroplanId(id)) return readJson<GetFormOutput>(formKey(id));
  const saved = await readJson<GetMicroplanFormOutput>(formKey(id));
  return saved ? fillable(saved) : null;
}

/** Fetches one form and keeps it. Resolves with its line for the list, or null when it cannot be filled in here. */
async function fetchBlank(id: string): Promise<Omit<BlankForm, "downloadedAt"> | null> {
  if (isMicroplanId(id)) {
    const form = await withTimeout(getMicroplanForm({ projectId: id.slice(microplanBlankId("").length) }), 30_000);
    if (!(await writeJson(formKey(id), form))) return null;
    return { id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
  }
  if (isSpecialId(id)) {
    // A special form (Bloomberg, BMZ Eye Health, SARMAAN) is kept in the shape every form is filled in from, with
    // the choices this account may pick from: its schools, its LGAs.
    const special = await withTimeout(getSpecialForm({ id }), 60_000);
    const form: GetFormOutput = {
      id: special.id,
      name: special.name,
      description: special.description,
      projectId: special.projectId,
      projectName: special.projectName,
      questionCount: special.questionCount,
      fillable: true,
      requireLocation: special.requireLocation,
      theme: special.theme,
      updatedAt: special.updatedAt,
      groups: special.groups,
    };
    if (!(await writeJson(formKey(id), form))) return null;
    return { id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
  }
  const form = await withTimeout(getForm({ id }), 30_000);
  if (!form.fillable || !(await writeJson(formKey(id), form))) return null;
  return { id: form.id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
}

/** Fetches the chosen forms, one at a time. Returns how many are now on the phone and how many could not be fetched. */
export async function downloadForms(ids: string[], onProgress?: (done: number) => void): Promise<{ downloaded: number; failed: number }> {
  await loadBlankForms();
  let downloaded = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      const blank = await fetchBlank(id);
      if (!blank) {
        failed++;
        onProgress?.(downloaded + failed);
        continue;
      }
      blanks = withBlank(blanks, { ...blank, downloadedAt: new Date().toISOString() });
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
