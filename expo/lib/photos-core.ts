// Pictures attached to a registration or a potential case, as plain data. A picture is kept on this phone until
// its entry is sent: stored first, then named in the record. Kept apart from the camera and files so it is testable.

/** One picture kept on this phone. On a phone it is a file named by `id`; in a browser it carries its own data. */
export interface LocalPhoto {
  id: string;
  data?: string | undefined;
}

/** The longest side a picture is shrunk to: enough to recognise a face or a limb, small enough for weak signal. */
export const LONG_EDGE = 1280;
/** The size used when a picture is still too heavy after the first shrink. */
export const SMALL_EDGE = 800;
/** The most text one picture may take when sent; the server accepts a little more. */
export const MAX_IMAGE_CHARS = 900_000;

export function isLocalPhoto(value: unknown): value is LocalPhoto {
  return !!value && typeof value === "object" && typeof (value as LocalPhoto).id === "string" && (value as LocalPhoto).id.length > 0;
}

/** The size to shrink to, keeping the shape; null when the picture is already small enough. */
export function shrinkTo(width: number, height: number, edge: number): { width: number } | { height: number } | null {
  if (!(width > 0) || !(height > 0) || Math.max(width, height) <= edge) return null;
  return width >= height ? { width: edge } : { height: edge };
}

/** The image text inside a browser picture, or null when it carries none. */
export function imageOf(data: string | undefined): string | null {
  const match = data ? /^data:image\/jpeg;base64,(.+)$/.exec(data) : null;
  return match?.[1] ?? null;
}

/** Shown on a sent entry whose picture the server would not keep, so the person knows to add it on the web. */
export const PHOTO_LEFT_OUT = "Sent without its picture: the server could not keep it. Add the picture from the web app.";

/**
 * What is named on the record once its pictures are stored: a registration carries one patient photograph, a
 * potential case its pictures in order. Null when there is nothing to name.
 */
export function photosToAttach(kind: string, paths: string[]): { kind: "beneficiary" | "casesearch"; paths: string[] } | null {
  if (paths.length === 0) return null;
  if (kind === "beneficiary") return { kind, paths: paths.slice(0, 1) };
  if (kind === "casesearch") return { kind, paths: paths.slice(0, 2) };
  return null;
}
