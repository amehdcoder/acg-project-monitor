// Choosing, keeping and sending the files of a Documents record on this phone. A picture is shrunk as every other
// picture is; any other file is copied into the app's own files so it survives without signal, and removed once
// its entry is sent or deleted.
import { requireOptionalNativeModule } from "expo";
import * as Crypto from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import { endingOf, typeOf, type LocalFile } from "./files-core";
import { capturePhoto, type PhotoSource } from "./photos";

// A version of the app made before files could be attached has no file chooser; loading it there would close the app.
const chooserPresent = Platform.OS === "web" || !!requireOptionalNativeModule("ExpoDocumentPicker");
const Chooser = chooserPresent ? (require("expo-document-picker") as typeof import("expo-document-picker")) : null;
const libraryPresent = Platform.OS === "web" || !!requireOptionalNativeModule("ExponentImagePicker");
const Library = libraryPresent ? (require("expo-image-picker") as typeof import("expo-image-picker")) : null;

export const fileChooserAvailable = chooserPresent;

/** The largest file a browser preview keeps: it has no files of its own, only what fits in its saved items. */
const BROWSER_LIMIT = 3 * 1024 * 1024;

export type FilesResult = { files: LocalFile[] } | { problem: string } | { cancelled: true };

const folder = () => new Directory(Paths.document, "attachments");
const stored = (file: LocalFile) => (file.photo ? new File(new Directory(Paths.document, "photos"), `${file.id}.jpg`) : new File(folder(), `${file.id}.${file.ext}`));

const asDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The file could not be read"));
    reader.readAsDataURL(blob);
  });

interface Picked {
  uri: string;
  name: string;
  mime: string | null | undefined;
  size: number | null | undefined;
  /** In a browser: the file itself. */
  blob?: Blob | undefined;
}

/** Copies one chosen file into the app's own files (or, in a browser, keeps its data). */
async function keep(picked: Picked): Promise<LocalFile | string> {
  const id = Crypto.randomUUID();
  const mime = typeOf(picked.name, picked.mime);
  const base = { id, name: picked.name, mime, ext: endingOf(picked.name, mime), capturedAt: new Date().toISOString() };
  if (Platform.OS === "web") {
    const blob = picked.blob ?? (await (await fetch(picked.uri)).blob());
    if (blob.size > BROWSER_LIMIT) return `${picked.name} is too large for this preview. Attach it from the app on a phone.`;
    return { ...base, size: blob.size, data: await asDataUrl(blob) };
  }
  const directory = folder();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const source = new File(picked.uri);
  const target = new File(directory, `${id}.${base.ext}`);
  source.copy(target);
  return { ...base, size: target.size || picked.size || 0 };
}

/** A picture, taken or chosen, shrunk and kept as the app keeps every picture. */
export async function addPhoto(source: PhotoSource): Promise<FilesResult> {
  const result = await capturePhoto(source);
  if ("cancelled" in result) return { cancelled: true };
  if ("problem" in result) return { problem: result.problem };
  const { id, data } = result.photo;
  const name = `Photo ${new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", ".")}.jpg`;
  const base = { id, name, mime: "image/jpeg", ext: "jpg", capturedAt: new Date().toISOString(), photo: true };
  if (data) return { files: [{ ...base, size: Math.round(((data.length - data.indexOf(",") - 1) * 3) / 4), data }] };
  try {
    return { files: [{ ...base, size: stored({ ...base, size: 0 }).size || 0 }] };
  } catch {
    return { problem: "The picture could not be kept. Try again." };
  }
}

/** A video already on this phone. Recording one is done with the phone's own camera first. */
export async function addVideo(): Promise<FilesResult> {
  if (!Library) return { problem: "Videos cannot be attached in this version of the app. Update the app to attach one." };
  try {
    const picked = await Library.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1, exif: false });
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return { cancelled: true };
    const mime = asset.mimeType ?? "video/mp4";
    const kept = await keep({ uri: asset.uri, name: asset.fileName ?? `Video.${endingOf("", mime)}`, mime, size: asset.fileSize, blob: asset.file });
    return typeof kept === "string" ? { problem: kept } : { files: [kept] };
  } catch {
    return { problem: "The video could not be opened. Try again." };
  }
}

/** Files chosen from this phone: audio clips, PDFs and other documents. */
export async function addFiles(types: string[]): Promise<FilesResult> {
  if (!Chooser) return { problem: "Files cannot be attached in this version of the app. Update the app to attach one." };
  try {
    const picked = await Chooser.getDocumentAsync({ type: types, multiple: true, copyToCacheDirectory: true });
    if (picked.canceled) return { cancelled: true };
    const files: LocalFile[] = [];
    for (const asset of picked.assets) {
      const kept = await keep({ uri: asset.uri, name: asset.name, mime: asset.mimeType, size: asset.size, blob: asset.file });
      if (typeof kept === "string") {
        forgetFiles(files);
        return { problem: kept };
      }
      files.push(kept);
    }
    return files.length ? { files } : { cancelled: true };
  } catch {
    return { problem: "The file could not be opened. Try again." };
  }
}

/** Whether the file is still on this phone. */
export function fileKept(file: LocalFile): boolean {
  if (file.data) return true;
  if (Platform.OS === "web") return false;
  try {
    return stored(file).exists;
  } catch {
    return false;
  }
}

/**
 * Sends one file to where the server said. Resolves the answer's status; no connection rejects, so the entry
 * stays ready. A file is sent whole, never read into memory: a video is far larger than the app may hold.
 */
export async function uploadFile(file: LocalFile, url: string): Promise<number> {
  const headers = { "content-type": file.mime, "x-upsert": "false", "cache-control": "max-age=3600" };
  if (file.data) {
    const body = await (await fetch(file.data)).blob();
    return (await fetch(url, { method: "PUT", headers, body })).status;
  }
  const result = await stored(file).upload(url, { httpMethod: "PUT", headers, mimeType: file.mime });
  return result.status;
}

/** Removes files that are no longer needed: removed from the form, sent, or deleted with their entry. */
export function forgetFiles(files: readonly LocalFile[] | null | undefined): void {
  if (!files || Platform.OS === "web") return;
  for (const file of files) {
    try {
      const kept = stored(file);
      if (kept.exists) kept.delete();
    } catch {
      // Left in place; nothing points at it any more.
    }
  }
}
