// The purpose-built forms (Bloomberg, BMZ Eye Health, SARMAAN) on the phone, as plain data. They are downloaded,
// filled in, kept and sent like any other form; their pictures are stored first and named in what is sent.
import { isLocalPhoto, type LocalPhoto } from "./photos-core";

const PREFIX = "special-";
/** A special form is kept on the phone once per project, under the id the server lists it with. */
export const isSpecialId = (id: string): boolean => id.startsWith(PREFIX);

/** The pictures among an entry's answers, each with the question it answers. */
export function localPhotosIn(answers: Record<string, unknown>): { key: string; photo: LocalPhoto }[] {
  return Object.entries(answers).flatMap(([key, value]) => (isLocalPhoto(value) ? [{ key, photo: value }] : []));
}

/** The answers as they are sent: each picture replaced by where the server keeps it. */
export function withStoredPhotos(answers: Record<string, unknown>, stored: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (!isLocalPhoto(value)) out[key] = value;
    else if (stored[key]) out[key] = stored[key];
  }
  return out;
}

export const PHOTO_GONE = "A picture for this entry is no longer on this phone. Delete the entry and fill the form in again.";

/** A drawn signature as the picture the web app shows: black strokes on a clear ground. */
export function signatureImage(strokes: string[], width: number, height: number): string | null {
  const drawn = strokes.filter((stroke) => stroke.includes("L"));
  if (!drawn.length || !(width > 0) || !(height > 0)) return null;
  const paths = drawn.map((d) => `<path d="${d}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}" width="${Math.round(width)}" height="${Math.round(height)}" fill="none" stroke="#111827" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** The most points one signature keeps: enough for any name, small enough to send on weak signal. */
export const MAX_SIGNATURE_POINTS = 4000;
