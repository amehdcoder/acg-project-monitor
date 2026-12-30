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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}" width="${Math.round(width)}" height="${Math.round(height)}" fill="none" stroke="${SIGNATURE_INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** A signature is ink on paper wherever it is shown, as the picture kept of it is. */
export const SIGNATURE_INK = "#111827";
export const SIGNATURE_PAPER = "#ffffff";

export interface DrawnSignature {
  width: number;
  height: number;
  strokes: string[];
  /** The part of the page that was signed on, with a little room around it: "x y width height". */
  frame: string;
}

/**
 * A signature drawn in this app, read back from the picture it is kept as, so it can be shown again. Null for a
 * picture made elsewhere (the web form keeps a PNG), which is shown as the image it is.
 */
export function signatureStrokes(value: string | null | undefined): DrawnSignature | null {
  if (!value || !value.startsWith("data:image/svg+xml")) return null;
  let svg: string;
  try {
    svg = decodeURIComponent(value.slice(value.indexOf(",") + 1));
  } catch {
    return null;
  }
  const box = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
  const strokes = [...svg.matchAll(/<path d="([ML0-9. ]+)"\/>/g)].flatMap((found) => (found[1] ? [found[1]] : []));
  const width = Number(box?.[1]);
  const height = Number(box?.[2]);
  if (!strokes.length || !(width > 0) || !(height > 0)) return null;
  const points = strokes.flatMap((stroke) => [...stroke.matchAll(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g)].map((found) => [Number(found[1]), Number(found[2])] as const));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const room = 12;
  const left = Math.max(0, Math.min(...xs) - room);
  const top = Math.max(0, Math.min(...ys) - room);
  const frame = `${left} ${top} ${Math.min(width, Math.max(...xs) + room) - left} ${Math.min(height, Math.max(...ys) + room) - top}`;
  return { width, height, strokes, frame };
}

/** Whether an answer is a signature picture the app can show. */
export const isSignaturePicture = (value: unknown): value is string => typeof value === "string" && /^data:image\/(png|jpeg|svg\+xml)[;,]/.test(value);

/** The most points one signature keeps: enough for any name, small enough to send on weak signal. */
export const MAX_SIGNATURE_POINTS = 4000;
