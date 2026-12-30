/** A position typed by hand, as the web form's Latitude and Longitude boxes. */
export interface TypedPosition {
  lat: number;
  lng: number;
  accuracy: null;
  source: "typed";
}

export const COORDS_NEEDED = "Enter both latitude (-90 to 90) and longitude (-180 to 180), or capture the location.";

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/** A typed number in decimal degrees within its range, or null. A comma is read as the decimal point. */
export function degrees(text: string, limit: number): number | null {
  const clean = text.trim().replace(",", ".");
  if (!DECIMAL.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

/** The position two typed boxes give: both must hold a valid number. */
export function typedPosition(latText: string, lngText: string): TypedPosition | null {
  const lat = degrees(latText, 90);
  const lng = degrees(lngText, 180);
  return lat === null || lng === null ? null : { lat, lng, accuracy: null, source: "typed" };
}

/** What the boxes show for a kept number: up to six decimals, as the web form reports a capture. */
export const degreesText = (value: number): string => String(Number(value.toFixed(6)));
