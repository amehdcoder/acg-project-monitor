// Pictures the phone attaches to a registration or a potential case. They are kept where the web app keeps them:
// the private `beneficiary-media` store, under `<project>/<record>/<picture>.jpg`, and resolved by signed link.

export const PHOTO_BUCKET = "beneficiary-media";
/** The largest picture kept. The phone shrinks pictures well below this before sending. */
export const MAX_PHOTO_BYTES = 700_000;
/** A potential case carries the affected area and one optional second view, as on the web form. */
export const MAX_CASE_PHOTOS = 2;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.jpg$`);

export const photoPath = (projectId: string, recordId: string, photoId: string): string =>
  `${projectId}/${recordId}/${photoId}.jpg`.toLowerCase();

/** True only for a picture stored for this very record, so one record can never point at another's picture. */
export function photoBelongsTo(path: string, projectId: string, recordId: string): boolean {
  const match = PATH.exec(path);
  return !!match && match[1] === projectId.toLowerCase() && match[2] === recordId.toLowerCase();
}

/** The picture's bytes, or why it cannot be kept. Only JPEG is accepted: it is what the phone always sends. */
export function decodeJpeg(base64: string): { bytes: Uint8Array } | { problem: string } {
  let raw: string;
  try {
    raw = atob(base64.replace(/\s+/g, ""));
  } catch {
    return { problem: "The picture could not be read" };
  }
  if (raw.length > MAX_PHOTO_BYTES) return { problem: "The picture is too large" };
  if (raw.length < 4 || raw.charCodeAt(0) !== 0xff || raw.charCodeAt(1) !== 0xd8 || raw.charCodeAt(2) !== 0xff) {
    return { problem: "The picture must be a JPEG image" };
  }
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { bytes };
}
