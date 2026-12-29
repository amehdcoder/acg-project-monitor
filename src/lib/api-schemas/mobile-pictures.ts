// Pictures a phone takes for a picture question of a form, a registration or a service. The web app keeps such a
// picture inside the saved answers, as the image itself; a phone cannot send several of them in one request, so it
// sends each one first, names it in the answers, and the server puts the images in place before saving.

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const REF = new RegExp(`^picture:(${UUID})$`);

/** How an answer names a picture that was sent ahead of its entry. */
export const pictureRef = (photoId: string): string => `picture:${photoId.toLowerCase()}`;

/** The pictures these answers name. */
export function pictureIds(answers: Record<string, unknown>): string[] {
  return Object.values(answers).flatMap((value) => {
    const match = typeof value === "string" ? REF.exec(value) : null;
    return match?.[1] ? [match[1]] : [];
  });
}

/** The answers with each named picture as the image itself; null when one of them was not received. */
export function withImages(answers: Record<string, unknown>, images: ReadonlyMap<string, string>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    const match = typeof value === "string" ? REF.exec(value) : null;
    if (!match?.[1]) {
      out[key] = value;
      continue;
    }
    const image = images.get(match[1]);
    if (!image) return null;
    out[key] = `data:image/jpeg;base64,${image}`;
  }
  return out;
}
