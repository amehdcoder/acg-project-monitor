// Documents on the phone: the files a record officer attaches for a person and the informed-consent
// acknowledgement they sign. Client-safe: no server imports. What is offered and attested comes from the web's own
// definition (`programmeModule/documentsDefinition.ts`), and what is saved is the row the web form saves.
import { z } from "zod/v4";

import {
  CONSENT_GIVERS,
  CONSENT_MODES,
  CONSENT_STATEMENT,
  DOCUMENT_ACCEPT,
  DOCUMENT_ATTESTATIONS,
  DOCUMENT_SERVICES,
} from "@/lib/programmeModule/documentsDefinition";

export const DOCUMENT_BUCKET = "beneficiary-media";
/** The largest single file the phone may attach: a short video on mobile data. */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
export const MAX_DOCUMENT_FILES = 12;

export type DocumentKind = "image" | "video" | "audio" | "document";

/** As the web's `kindOf`. */
export const kindOfMime = (mime: string): DocumentKind =>
  mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document";

const EXTENSIONS: Record<string, string> = {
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

/** The file ending kept in the store: from the file's own name when it has a plain one, else from its type. */
export function documentExtension(name: string, mime: string): string {
  const own = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim())?.[1]?.toLowerCase();
  return own ?? EXTENSIONS[mime.toLowerCase()] ?? "bin";
}

/** Whether a file of this type and name suits the chosen document type, by the web form's own list. */
export function documentAccepted(service: string, mime: string, name: string): boolean {
  const accept = DOCUMENT_ACCEPT[service];
  if (!accept) return true;
  const ending = `.${documentExtension(name, mime)}`;
  return accept.split(",").some((rule) => {
    const wanted = rule.trim().toLowerCase();
    if (wanted.startsWith(".")) return wanted === ending;
    if (wanted.endsWith("/*")) return mime.toLowerCase().startsWith(wanted.slice(0, -1));
    return wanted === mime.toLowerCase();
  });
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.[a-z0-9]{1,8}$`);

/** Where a person's file is kept: the web's own folder, `<project>/<person>/<file>.<ending>`. */
export const documentPath = (projectId: string, beneficiaryId: string, fileId: string, extension: string): string =>
  `${projectId}/${beneficiaryId}/${fileId}.${extension}`.toLowerCase();

/** True only for a file kept for this very person, so one record can never name another person's file. */
export function documentBelongsTo(path: string, projectId: string, beneficiaryId: string): boolean {
  const match = PATH.exec(path);
  return !!match && match[1] === projectId.toLowerCase() && match[2] === beneficiaryId.toLowerCase();
}

export const DocumentAttachment = z.object({
  /** Where the file was stored, as `startDocumentUpload` answered. */
  path: z.string().min(10).max(300),
  name: z.string().trim().min(1).max(200),
  mime: z.string().trim().min(3).max(120),
  size: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
  capturedAt: z.iso.datetime({ offset: true }),
});

export const DocumentConsent = z.object({
  givenBy: z.string().trim().min(1).max(40),
  givenByName: z.string().trim().max(200).nullable().optional(),
  relationship: z.string().trim().max(120).nullable().optional(),
  language: z.string().trim().max(80).nullable().optional(),
  mode: z.string().trim().min(1).max(40),
  witnessName: z.string().trim().max(200).nullable().optional(),
  /** The ids of the statements the officer ticked. */
  confirmed: z.array(z.string().max(40)).max(20),
  officerName: z.string().trim().max(200),
  officerDesignation: z.string().trim().max(120).nullable().optional(),
  /** The officer's signature as a small picture. */
  signature: z.string().min(20).max(400_000),
  signedAt: z.iso.datetime({ offset: true }),
});
export type DocumentConsentShape = z.infer<typeof DocumentConsent>;

/** What the Documents form offers; sent with a project's records set-up so the form opens without signal. */
export const DocumentsSetup = z.object({
  /** The programme area that is Documents in this project. */
  componentKey: z.string(),
  services: z.array(z.string()),
  /** The kinds of file each document type takes, as the web lists them (`image/*`, `.docx`). */
  accept: z.record(z.string(), z.array(z.string())),
  attestations: z.array(z.object({ id: z.string(), text: z.string() })),
  statement: z.string(),
  givers: z.array(z.object({ value: z.string(), label: z.string() })),
  modes: z.array(z.object({ value: z.string(), label: z.string(), witness: z.boolean() })),
  maxFiles: z.number(),
  maxFileBytes: z.number(),
});

export function documentsSetup(component: { key: string; services: string[] }): z.infer<typeof DocumentsSetup> {
  const services = component.services.length ? component.services : DOCUMENT_SERVICES;
  return {
    componentKey: component.key,
    services,
    accept: Object.fromEntries(services.map((service) => [service, (DOCUMENT_ACCEPT[service] ?? "").split(",").map((rule) => rule.trim()).filter(Boolean)])),
    attestations: DOCUMENT_ATTESTATIONS.map((item) => ({ ...item })),
    statement: CONSENT_STATEMENT,
    givers: CONSENT_GIVERS.map((item) => ({ ...item })),
    modes: CONSENT_MODES.map((item) => ({ ...item, witness: item.value !== "signature" })),
    maxFiles: MAX_DOCUMENT_FILES,
    maxFileBytes: MAX_DOCUMENT_BYTES,
  };
}

/** Why a consent acknowledgement is not complete, by the web form's rule; null when it is. */
export function consentProblem(consent: DocumentConsentShape): string | null {
  if (!CONSENT_GIVERS.some((item) => item.value === consent.givenBy)) return "Choose who gave consent";
  if (!CONSENT_MODES.some((item) => item.value === consent.mode)) return "Choose how consent was given";
  if (!DOCUMENT_ATTESTATIONS.every((item) => consent.confirmed.includes(item.id))) return "Every consent statement must be confirmed";
  if (consent.officerName.trim().length < 2) return "Enter the record officer's full name";
  if (!consent.signature.startsWith("data:image/")) return "The record officer must sign";
  if (consent.mode !== "signature" && (consent.witnessName ?? "").trim().length < 2) return "Enter the impartial witness's name";
  return null;
}

/** The `data` the web form saves with a document. */
export function documentData(
  attachments: z.infer<typeof DocumentAttachment>[],
  consent: DocumentConsentShape,
  notes: string | null | undefined,
  userId: string,
): Record<string, unknown> {
  return {
    attachment_count: attachments.length,
    attachments: attachments.map((file) => ({
      ref: file.path,
      name: file.name,
      mime: file.mime,
      size: file.size,
      kind: kindOfMime(file.mime),
      captured_at: file.capturedAt,
    })),
    ...(notes?.trim() ? { notes: notes.trim() } : {}),
    informed_consent: {
      statement: CONSENT_STATEMENT,
      given_by: consent.givenBy,
      given_by_name: consent.givenByName?.trim() || null,
      relationship: consent.givenBy === "beneficiary" ? null : consent.relationship?.trim() || null,
      language_of_explanation: consent.language?.trim() || null,
      mode: consent.mode,
      witness_name: consent.mode !== "signature" ? (consent.witnessName?.trim() ?? null) : null,
      attestations: DOCUMENT_ATTESTATIONS.map((item) => ({ id: item.id, text: item.text, confirmed: true })),
      officer_name: consent.officerName.trim(),
      officer_designation: consent.officerDesignation?.trim() || null,
      officer_signature: consent.signature,
      signed_at: consent.signedAt,
      signed_by: userId,
    },
  };
}
