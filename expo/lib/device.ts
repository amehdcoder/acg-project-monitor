// A phone that joined a project without an account. It holds a device token in place of a sign-in: the token is
// kept in the phone's secure store, never with the saved work, and is what lets the phone read its project and
// send entries. Joining needs a connection once; after that everything opens without one.
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { getDeviceSession, getDeviceWorkspace, getMobileHome, joinProject, type GetDeviceWorkspaceOutput, type GetMobileHomeOutput } from "./api.gen";
import { getAccessToken } from "./api-auth";
import { homeOf, isDeviceAccount } from "./device-core";
import { setTokenProvider } from "./lovable-api";
import { readDeviceJson, storageAccount, writeDeviceJson } from "./storage";
import { withTimeout } from "./timeout";

export type Workspace = GetDeviceWorkspaceOutput;

const TOKEN = "amehnities.device-token";
const INSTALL = "install-id";
// Quick view runs in a browser, which has no secure store.
const web = Platform.OS === "web";

let token: string | null | undefined;

export async function deviceToken(): Promise<string | null> {
  if (token !== undefined) return token;
  try {
    token = web ? await AsyncStorage.getItem(TOKEN) : await SecureStore.getItemAsync(TOKEN);
  } catch {
    // Not readable just now (a locked phone): asked again next time rather than taken for "never joined".
    return null;
  }
  return token;
}

async function keepToken(value: string | null): Promise<void> {
  token = value;
  recent = null;
  access = null;
  try {
    if (value === null) await (web ? AsyncStorage.removeItem(TOKEN) : SecureStore.deleteItemAsync(TOKEN));
    else await (web ? AsyncStorage.setItem(TOKEN, value) : SecureStore.setItemAsync(TOKEN, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }));
  } catch {
    // Still held for this run; the person joins again if the phone could not keep it.
  }
}

/** One id per installed app, so joining a project again replaces this phone's earlier access. */
async function installId(): Promise<string> {
  const saved = await readDeviceJson<string>(INSTALL);
  if (typeof saved === "string" && saved) return saved;
  const made = Crypto.randomUUID();
  await writeDeviceJson(INSTALL, made);
  return made;
}

/** Joins the project the code names. Rejects with the server's own words when the code, PIN or name is refused. */
export async function join(input: { code: string; pin?: string; label: string }): Promise<Workspace> {
  const pin = input.pin?.trim();
  const reply = await withTimeout(joinProject({ code: input.code.trim().toUpperCase().replace(/\s+/g, ""), label: input.label.trim(), deviceId: await installId(), ...(pin ? { pin } : {}) }), 60_000);
  await keepToken(reply.token);
  return reply.workspace;
}

export const forgetDevice = (): Promise<void> => keepToken(null);

let recent: { at: number; read: Promise<Workspace> } | null = null;

/** The project as it is set up now. Screens that ask together share one read. */
export function fetchWorkspace(): Promise<Workspace> {
  if (recent && Date.now() - recent.at < 20_000) return recent.read;
  const read = (async () => {
    const held = await deviceToken();
    if (!held) throw new Error("This phone has not joined a project");
    return await withTimeout(getDeviceWorkspace({ token: held }), 60_000);
  })();
  recent = { at: Date.now(), read };
  read.catch(() => {
    if (recent?.read === read) recent = null;
  });
  return read;
}

// Records and Quizzes on a joined phone. The server gives the phone short-lived access as the project's collection
// account, renewed with the device token, so those tabs run through the same operations as for a signed-in person.
let access: { token: string; until: number } | null = null;
let asking: Promise<string | null> | null = null;
// The request that asks for the access must itself go without one.
let bare = false;

async function ask(): Promise<string | null> {
  const held = await deviceToken();
  if (!held) return null;
  try {
    bare = true;
    const call = getDeviceSession({ token: held });
    bare = false;
    const reply = await withTimeout(call, 30_000);
    access = { token: reply.accessToken, until: Date.parse(reply.expiresAt) };
    return access.token;
  } catch {
    bare = false;
    // No signal just now: what is held is still used while it lasts.
    return access && access.until > Date.now() ? access.token : null;
  }
}

/** The joined phone's access to its project's Records and Quizzes; null when it cannot be had just now. */
export function collectorToken(fresh = false): Promise<string | null> {
  if (fresh) access = null;
  if (access && access.until - Date.now() > 120_000) return Promise.resolve(access.token);
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

setTokenProvider(() => {
  if (bare) {
    bare = false;
    return Promise.resolve(null);
  }
  return isDeviceAccount(storageAccount() ?? "") ? collectorToken() : getAccessToken();
});

/** What quiz operations are told about a joined phone, so each phone holds its own result. */
export async function quizDevice(): Promise<{ device?: string }> {
  if (!isDeviceAccount(storageAccount() ?? "")) return {};
  const held = await deviceToken();
  return held ? { device: held } : {};
}

/**
 * The joined project as the app's home: its forms from the workspace, and whether Beneficiary Records is set up
 * for it. When that cannot be asked just now, `fallback` (what the phone last knew) answers for Records.
 */
export async function deviceHome(workspace?: Workspace, fallback?: GetMobileHomeOutput | null): Promise<GetMobileHomeOutput> {
  const home = homeOf(workspace ?? (await fetchWorkspace()));
  const own = home.projects[0];
  if (!own) return home;
  let records: { recordsEnabled: boolean; recordsTitle: string | null } | undefined;
  try {
    const found = (await withTimeout(getMobileHome(), 20_000)).projects.find((project) => project.id === own.id);
    records = { recordsEnabled: found?.recordsEnabled === true, recordsTitle: found?.recordsTitle ?? null };
  } catch {
    const before = fallback?.projects.find((project) => project.id === own.id);
    if (before) records = { recordsEnabled: before.recordsEnabled, recordsTitle: before.recordsTitle };
  }
  return records ? { ...home, projects: [{ ...own, ...records }] } : home;
}
