// Blank forms on this phone. A form is filled in from the copy downloaded here, never from the network, so it
// opens without signal. Downloading and updating happen only when the person chooses them.
import { useSyncExternalStore } from "react";

import { getForm, getKoboForm, getMicroplanForm, getSpecialForm, type GetFormOutput, type GetKoboFormOutput, type GetMicroplanFormOutput } from "./api.gen";
import { withBlank, type BlankForm } from "./blank-core";
import { fetchWorkspace, type Workspace } from "./device";
import { isDeviceAccount } from "./device-core";
import { isKoboId, KOBO_SECTION } from "./kobo/engine";
import { bankOptions, isMicroplanId, microplanBlankId, microplanName, withPlaces } from "./microplan-core";
import { isSpecialId } from "./special-core";
import { listKeys, readJson, readStored, removeKeys, storageAccount, writeJson } from "./storage";
import { withTimeout } from "./timeout";

const INDEX = "blank:index";
const formKey = (id: string) => `blank:form:${id}`;

let blanks: BlankForm[] = [];
let loaded: Promise<boolean> | null = null;
let generation = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** The list rebuilt from the forms themselves, for a list that is lost or can no longer be understood. */
async function rebuilt(): Promise<BlankForm[] | null> {
  const names = await listKeys(formKey(""));
  if (!names) return null;
  const found: BlankForm[] = [];
  for (const name of names) {
    const form = await readJson<GetFormOutput>(name);
    if (!form || typeof form.name !== "string") continue;
    const id = name.slice(formKey("").length);
    found.push({ id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt, downloadedAt: form.updatedAt });
  }
  return found;
}

/** Resolves false when the list of forms could not be read; it is then left alone and read again next time. */
export function loadBlankForms(): Promise<boolean> {
  const mine = generation;
  loaded ??= (async () => {
    const saved = await readStored<BlankForm[]>(INDEX);
    let list: BlankForm[] | null = null;
    if (saved.ok && Array.isArray(saved.value)) list = saved.value;
    // No list, or one that cannot be understood: the forms themselves are still on the phone.
    else if (saved.ok || saved.damaged) {
      list = await rebuilt();
      if (list?.length) await writeJson(INDEX, list);
    }
    if (mine !== generation) return false;
    if (!list) {
      loaded = null;
      return false;
    }
    blanks = list.map((blank) => (isMicroplanId(blank.id) ? { ...blank, name: microplanName(blank.name) } : blank));
    notify();
    return true;
  })();
  return loaded;
}

export function resetBlankForms() {
  generation++;
  blanks = [];
  loaded = null;
  notify();
}

/**
 * The Geospatial Microplanning form is kept with its places and its bank list; they become the choices of the
 * State, LGA, Ward and bank questions when it opens. A copy kept before the form was drawn as its web version
 * has no look of its own and opens as it always did.
 */
function fillable(saved: GetMicroplanFormOutput): GetFormOutput {
  const banks = bankOptions(saved.banks ?? []);
  const design = saved.design ?? null;
  return {
    id: microplanBlankId(saved.projectId),
    name: microplanName(saved.name),
    description: null,
    projectId: saved.projectId,
    projectName: saved.projectName,
    questionCount: saved.questionCount,
    fillable: true,
    requireLocation: false,
    theme: saved.theme ?? null,
    // The card repeated per CDD offers the same banks as the form's own cards.
    design: design ? { ...design, repeats: (design.repeats ?? []).map((repeat) => ({ ...repeat, template: withPlaces([repeat.template], {}, banks)[0] ?? repeat.template })) } : null,
    updatedAt: saved.updatedAt,
    groups: withPlaces(saved.groups, saved.places, banks),
  };
}

/** A KoboToolbox form as it was downloaded: its own rows, rules and choice lists, kept whole. */
export type KeptKoboForm = GetKoboFormOutput & { projectId: string; projectName: string };

export async function readKoboForm(id: string): Promise<KeptKoboForm | null> {
  const saved = await readJson<KeptKoboForm>(formKey(id));
  return saved && Array.isArray(saved.rows) ? saved : null;
}

export async function readBlankForm(id: string): Promise<GetFormOutput | null> {
  // A KoboToolbox form is not drawn from sections of questions; it is read with readKoboForm.
  if (isKoboId(id)) return null;
  if (!isMicroplanId(id)) return readJson<GetFormOutput>(formKey(id));
  const saved = await readJson<GetMicroplanFormOutput>(formKey(id));
  return saved ? fillable(saved) : null;
}

/** Keeps one form of a joined project from the project as the server gave it. */
async function keepFromWorkspace(workspace: Workspace, id: string): Promise<Omit<BlankForm, "downloadedAt"> | null> {
  if (isMicroplanId(id)) {
    const form = workspace.microplan;
    if (!form || microplanBlankId(form.projectId) !== id || !(await writeJson(formKey(id), form))) return null;
    return { id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
  }
  const form = workspace.forms.find((item) => item.id === id);
  if (!form || !form.fillable || !(await writeJson(formKey(id), form))) return null;
  return { id: form.id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
}

/** The ids of every form a joined project gives this phone. */
export const workspaceFormIds = (workspace: Workspace): string[] => [...workspace.forms.filter((form) => form.fillable).map((form) => form.id), ...(workspace.microplan ? [microplanBlankId(workspace.microplan.projectId)] : [])];

/** Keeps every form of the project just joined, so the phone can collect without signal straight away. */
export async function keepDeviceForms(workspace: Workspace): Promise<{ downloaded: number; failed: number }> {
  if (!(await loadBlankForms())) return { downloaded: 0, failed: workspaceFormIds(workspace).length };
  let next = blanks;
  let downloaded = 0;
  let failed = 0;
  for (const id of workspaceFormIds(workspace)) {
    const blank = await keepFromWorkspace(workspace, id);
    if (!blank) {
      failed++;
      continue;
    }
    next = withBlank(next, { ...blank, downloadedAt: new Date().toISOString() });
    downloaded++;
  }
  if (downloaded && !(await writeJson(INDEX, next))) return { downloaded: 0, failed: downloaded + failed };
  blanks = next;
  notify();
  return { downloaded, failed };
}

/** Fetches one form and keeps it. Resolves with its line for the list, or null when it cannot be filled in here. */
async function fetchBlank(id: string): Promise<Omit<BlankForm, "downloadedAt"> | null> {
  // A phone that joined a project by code reads its forms from that project, not from an account.
  if (isDeviceAccount(storageAccount())) return keepFromWorkspace(await fetchWorkspace(), id);
  if (isMicroplanId(id)) {
    const form = await withTimeout(getMicroplanForm({ projectId: id.slice(microplanBlankId("").length) }), 30_000);
    if (!(await writeJson(formKey(id), form))) return null;
    return { id, name: form.name, projectId: form.projectId, projectName: form.projectName, questionCount: form.questionCount, updatedAt: form.updatedAt };
  }
  if (isKoboId(id)) {
    // A connected KoboToolbox form comes with every choice list it uses, so it is given longer to arrive.
    const form = await withTimeout(getKoboForm({ id }), 120_000);
    if (!form.fillable) return null;
    const kept: KeptKoboForm = { ...form, name: form.detail ? `${form.name} (${form.detail})` : form.name, projectId: "", projectName: KOBO_SECTION };
    if (!(await writeJson(formKey(id), kept))) return null;
    return { id, name: kept.name, projectId: "", projectName: KOBO_SECTION, questionCount: form.questionCount, updatedAt: form.updatedAt };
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
      design: special.design,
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
  // Without the list of what is already here, adding to it would drop the forms it names.
  if (!(await loadBlankForms())) return { downloaded: 0, failed: ids.length };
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
      const next = withBlank(blanks, { ...blank, downloadedAt: new Date().toISOString() });
      if (!(await writeJson(INDEX, next))) {
        failed++;
        onProgress?.(downloaded + failed);
        continue;
      }
      blanks = next;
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
  if (!(await loadBlankForms())) return;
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
