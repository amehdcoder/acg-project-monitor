// Structured chat message payloads (Poll, Location, Event) stored as JSON in
// chat_messages.content with the matching message_type. Mirrors WhatsApp.

export interface PollPayload {
  kind: "poll";
  question: string;
  options: string[];
  allowMultiple: boolean;
}

export interface LocationPayload {
  kind: "location";
  lat: number;
  lng: number;
  label?: string | undefined;
  address?: string | undefined;
  accuracy?: number | undefined; // horizontal accuracy in metres
  /** Set on a live location: when it stops by itself (ISO). */
  liveUntil?: string | undefined;
  /** Set once the sender stopped sharing (ISO). */
  liveEnded?: string | undefined;
  /** When a live location last moved (ISO). */
  updatedAt?: string | undefined;
}

export interface EventPayload {
  kind: "event";
  name: string;
  description?: string | undefined;
  startsAt: string; // ISO
  endsAt?: string | null | undefined; // ISO
  location?: string | undefined;
  reminder?: string | undefined; // e.g. "1 hour before"
  allowGuests?: boolean | undefined;
  /** True once the person who made the event called it off. */
  cancelled?: boolean | undefined;
}

export type SpecialPayload = PollPayload | LocationPayload | EventPayload;

export function parseSpecial(
  type: string,
  content: string,
): SpecialPayload | null {
  if (type !== "poll" && type !== "location" && type !== "event") return null;
  try {
    const data = JSON.parse(content);
    if (data && typeof data === "object" && data.kind === type) {
      return data as SpecialPayload;
    }
  } catch {
    /* not valid JSON */
  }
  return null;
}

/* ───────────── Rules shared by the chat's location, poll and event messages ───────────── */

export const LIVE_CHOICES = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 480, label: "8 hours" },
] as const;

/** A live location is live until its time is up or its sender stopped it. */
export function isLive(location: Pick<LocationPayload, "liveUntil" | "liveEnded">, now: number): boolean {
  if (!location.liveUntil || location.liveEnded) return false;
  const until = new Date(location.liveUntil).getTime();
  return Number.isFinite(until) && until > now;
}

/** Metres between two positions. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface MapTile {
  url: string;
  left: number;
  top: number;
}

/** The map tiles that fill a box of the given size with the position at its centre, and where each one sits. */
export function mapTiles(lat: number, lng: number, zoom: number, width: number, height: number): MapTile[] {
  const size = 256;
  const count = 2 ** zoom;
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const x = ((lng + 180) / 360) * count * size;
  const y = ((1 - Math.log(Math.tan((clamped * Math.PI) / 180) + 1 / Math.cos((clamped * Math.PI) / 180)) / Math.PI) / 2) * count * size;
  const left = x - width / 2;
  const top = y - height / 2;
  const tiles: MapTile[] = [];
  for (let tx = Math.floor(left / size); tx * size < left + width; tx += 1) {
    for (let ty = Math.floor(top / size); ty * size < top + height; ty += 1) {
      if (ty < 0 || ty >= count) continue;
      const wrapped = ((tx % count) + count) % count;
      tiles.push({ url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`, left: Math.round(tx * size - left), top: Math.round(ty * size - top) });
    }
  }
  return tiles;
}

/** Options as they are sent: trimmed, empty ones dropped; `repeated` names an option written twice. */
export function pollOptions(list: string[]): { clean: string[]; repeated: string | null } {
  const clean = list.map((option) => option.trim()).filter(Boolean);
  const seen = new Set<string>();
  let repeated: string | null = null;
  for (const option of clean) {
    const key = option.toLowerCase();
    if (seen.has(key) && !repeated) repeated = option;
    seen.add(key);
  }
  return { clean, repeated };
}

/** The option rows a poll form shows: always one empty row after the last written one, up to twelve. */
export function pollRows(list: string[], max = 12): string[] {
  const rows = [...list];
  while (rows.length > 2 && !rows[rows.length - 1]?.trim() && !rows[rows.length - 2]?.trim()) rows.pop();
  if (rows.length < max && rows[rows.length - 1]?.trim()) rows.push("");
  while (rows.length < 2) rows.push("");
  return rows;
}

const icsStamp = (at: string) => new Date(at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** The event as a calendar file any calendar app opens; one without an end lasts an hour. */
export function eventIcs(event: EventPayload, id: string): string {
  const end = event.endsAt ?? new Date(new Date(event.startsAt).getTime() + 3_600_000).toISOString();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Amehnities//Chat//EN",
    "BEGIN:VEVENT",
    `UID:${id}@amehnities.org`,
    `DTSTAMP:${icsStamp(event.startsAt)}`,
    `DTSTART:${icsStamp(event.startsAt)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsText(event.name)}`,
    ...(event.location ? [`LOCATION:${icsText(event.location)}`] : []),
    ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
    ...(event.cancelled ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
