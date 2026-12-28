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

/**
 * Names the stored pictures in what is sent: a registration carries one patient photograph, a potential case its
 * pictures in order. With no picture stored the entry is sent exactly as it was.
 */
export function withPhotos(kind: string, payload: Record<string, unknown>, paths: string[]): Record<string, unknown> {
  if (paths.length === 0) return payload;
  if (kind === "beneficiary") return { ...payload, photoPath: paths[0] };
  if (kind === "casesearch") return { ...payload, photos: paths };
  return payload;
}
