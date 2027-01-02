// Sending what a chat message carries besides words: a picture, a file or a voice note is stored first, under its
// own id so a retry never stores it twice, and the message then names it.
import { File } from "expo-file-system";
import { Platform } from "react-native";

import { startChatUpload } from "./api.gen";
import { type LocalFile } from "./files-core";
import { uploadFile } from "./files";
import { photoUri } from "./photos";

/** Something waiting to be sent with a message. `uri` is set for a recording, which is not one of the app's kept files. */
export interface Outgoing {
  file: LocalFile;
  uri?: string | undefined;
}

/** What an image view shows for a picture that has not been sent yet. */
export const previewUri = (out: Outgoing): string | null => (out.file.mime.startsWith("image/") ? (out.uri ?? (out.file.photo ? photoUri({ id: out.file.id, ...(out.file.data ? { data: out.file.data } : {}) }) : (out.file.data ?? null))) : null);

async function put(out: Outgoing, url: string): Promise<number> {
  if (!out.uri) return uploadFile(out.file, url);
  const headers = { "content-type": out.file.mime, "x-upsert": "false", "cache-control": "max-age=3600" };
  if (Platform.OS === "web") {
    const body = await (await fetch(out.uri)).blob();
    return (await fetch(url, { method: "PUT", headers, body })).status;
  }
  return (await new File(out.uri).upload(url, { httpMethod: "PUT", headers, mimeType: out.file.mime })).status;
}

/** Stores the file and resolves what the message names. Throws when it could not be stored. */
export async function storeChatFile(chatId: string, out: Outgoing): Promise<{ path: string; mime: string; name: string }> {
  const { file } = out;
  const place = await startChatUpload({ chatId, fileId: file.id, name: file.name, mime: file.mime, size: Math.max(1, file.size) });
  if (place.uploadUrl) {
    const status = await put(out, place.uploadUrl);
    // 409: already there, the answer to an earlier attempt was lost.
    if (status !== 409 && (status < 200 || status >= 300)) throw new Error(`upload ${status}`);
  }
  return { path: place.path, mime: file.mime, name: file.name };
}
