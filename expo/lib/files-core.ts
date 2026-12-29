// Files attached to a person's Documents record (consent forms, pictures, videos, audio clips), as plain data. A
// file is kept on this phone until its entry is sent: stored first, then named in the record. Kept apart from the
// pickers and the file system so its rules are testable. The kinds and endings mirror
// `src/lib/api-schemas/mobile-documents.ts`; keep them in step.

export type FileKind = "image" | "video" | "audio" | "document";

/** One file kept on this phone. On a phone it is a file named by `id`; in a browser it carries its own data. */
export interface LocalFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  capturedAt: string;
  /** The file's ending as it is kept. */
  ext: string;
  /** True for a picture taken or chosen through the camera tools: it is kept with the other pictures. */
  photo?: boolean | undefined;
  /** In a browser only: the file itself. */
  data?: string | undefined;
}

export function isLocalFile(value: unknown): value is LocalFile {
  const file = value as Partial<LocalFile> | null;
  return !!file && typeof file === "object" && typeof file.id === "string" && !!file.id && typeof file.name === "string" && typeof file.mime === "string" && typeof file.size === "number";
}

/** The files named in what an entry sends; empty for an entry that carries none. */
export function localFilesOf(payload: Record<string, unknown> | null | undefined): LocalFile[] {
  const files = payload?.["files"];
  return Array.isArray(files) ? files.filter(isLocalFile) : [];
}

export const kindOf = (mime: string): FileKind => (mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document");

const ENDINGS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/3gpp": "3gp",
  "video/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/amr": "amr",
  "audio/3gpp": "3gp",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.oasis.opendocument.text": "odt",
};

const TYPES: Record<string, string> = Object.fromEntries(Object.entries(ENDINGS).map(([mime, ending]) => [ending, mime]).reverse());

/** The ending a file is kept under: its own when its name has a plain one, else the usual one for its type. */
export function endingOf(name: string, mime: string): string {
  const own = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim())?.[1]?.toLowerCase();
  return own ?? ENDINGS[mime.toLowerCase()] ?? "bin";
}

/** A file's type when the phone did not say: read from its ending. */
export const typeOf = (name: string, mime: string | null | undefined): string => mime?.trim() || TYPES[endingOf(name, "")] || "application/octet-stream";

/** Whether a file suits the rules a document type lists (`image/*`, `application/pdf`, `.docx`). No rules takes anything. */
export function accepted(rules: readonly string[] | undefined, mime: string, name: string): boolean {
  if (!rules?.length) return true;
  const ending = `.${endingOf(name, mime)}`;
  const type = mime.toLowerCase();
  return rules.some((rule) => {
    const wanted = rule.trim().toLowerCase();
    if (wanted.startsWith(".")) return wanted === ending;
    if (wanted.endsWith("/*")) return type.startsWith(wanted.slice(0, -1));
    return wanted === type;
  });
}

/** What a document type lets the person attach, so the form offers only the buttons that apply. */
export function offered(rules: readonly string[] | undefined): { photo: boolean; video: boolean; audio: boolean; file: boolean } {
  if (!rules?.length) return { photo: true, video: true, audio: true, file: true };
  const has = (prefix: string) => rules.some((rule) => rule.trim().toLowerCase().startsWith(prefix));
  return { photo: has("image/"), video: has("video/"), audio: has("audio/"), file: rules.some((rule) => /^(application\/|text\/|\.)/.test(rule.trim().toLowerCase())) };
}

const DOCUMENT_TYPES: Record<string, string> = {
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".odt": "application/vnd.oasis.opendocument.text",
};

/** The types the phone's file chooser is asked for: everything a document type lists except pictures and videos, which have their own buttons. */
export function chooserTypes(rules: readonly string[] | undefined, kind: "audio" | "file"): string[] {
  const list = (rules ?? []).map((rule) => rule.trim().toLowerCase());
  if (kind === "audio") return list.filter((rule) => rule.startsWith("audio/"));
  const types = list.flatMap((rule) => (rule.startsWith(".") ? (DOCUMENT_TYPES[rule] ? [DOCUMENT_TYPES[rule]] : []) : rule.startsWith("application/") || rule.startsWith("text/") ? [rule] : []));
  return types.length ? [...new Set(types)] : ["*/*"];
}

export const prettySize = (bytes: number): string => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Why a chosen file cannot be attached; null when it can. */
export function fileProblem(file: { name: string; mime: string; size: number }, rules: readonly string[] | undefined, limits: { maxFileBytes: number; maxFiles: number }, attached: number, what: string): string | null {
  if (attached >= limits.maxFiles) return `No more than ${limits.maxFiles} files can be attached to one record.`;
  if (!accepted(rules, file.mime, file.name)) return `${file.name} is not a kind of file "${what}" takes.`;
  if (!(file.size > 0)) return `${file.name} is empty.`;
  if (file.size > limits.maxFileBytes) return `${file.name} is ${prettySize(file.size)}. The largest file that can be attached is ${prettySize(limits.maxFileBytes)}.`;
  return null;
}

export interface ConsentAnswers {
  givenBy: string;
  givenByName: string;
  relationship: string;
  language: string;
  mode: string;
  witnessName: string;
  confirmed: string[];
  officerName: string;
  officerDesignation: string;
  signature: string | null;
}

/** Reasons a Documents record cannot be saved yet, in the order the form asks; null when it can. Mirrors the web form's rule. */
export function documentProblem(
  input: { serviceName: string; date: string; files: number; consent: ConsentAnswers },
  setup: { attestations: readonly { id: string }[]; modes: readonly { value: string; witness: boolean }[] },
  today: string,
): string | null {
  if (!input.serviceName) return "Choose the document type.";
  if (input.date > today) return "The date obtained cannot be in the future.";
  if (input.files < 1) return "Attach at least one file.";
  if (!input.consent.givenBy) return "Choose who gave consent.";
  if (!input.consent.mode) return "Choose how consent was given.";
  if (setup.modes.find((mode) => mode.value === input.consent.mode)?.witness && input.consent.witnessName.trim().length < 2) return "Enter the impartial witness's name.";
  if (!setup.attestations.every((item) => input.consent.confirmed.includes(item.id))) return "Confirm every consent statement.";
  if (input.consent.officerName.trim().length < 2) return "Enter the record officer's full name.";
  if (!input.consent.signature) return "The record officer must sign.";
  return null;
}

export const FILE_GONE = "A file attached to this entry is no longer on this phone. Delete the entry and record the document again.";
