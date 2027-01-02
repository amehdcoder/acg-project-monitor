// What the Chat tab shows and in which order. Pure: no React, no network, no clock of its own.

export type Rsvp = "going" | "maybe" | "no";
export interface ChatFile {
  url: string | null;
  name: string;
  mime: string;
  kind: string;
}
export interface ChatPoll {
  question: string;
  multiple: boolean;
  voters: number;
  options: { text: string; votes: number; mine: boolean; faces?: ChatFace[] | undefined }[];
}
export interface ChatFace {
  name: string;
  avatarUrl: string | null;
}
export interface ChatPlace {
  lat: number;
  lng: number;
  label: string | null;
  address: string | null;
  accuracy?: number | null | undefined;
  liveUntil?: string | null | undefined;
  live?: boolean | undefined;
  updatedAt?: string | null | undefined;
}
export interface ChatEvent {
  name: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  going: number;
  maybe: number;
  no: number;
  mine: string | null;
  cancelled?: boolean | undefined;
  faces?: ChatFace[] | undefined;
}

export interface ChatMsg {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  text: string;
  label: string | null;
  imageUrl: string | null;
  reply: { senderName: string; text: string } | null;
  edited: boolean;
  at: string;
  /** "text", "poll", "location", "event" or "system"; a kind this version does not know is shown by its words. */
  kind?: string | undefined;
  replyToId?: string | null | undefined;
  file?: ChatFile | null | undefined;
  poll?: ChatPoll | null | undefined;
  place?: ChatPlace | null | undefined;
  event?: ChatEvent | null | undefined;
  reactions?: { emoji: string; count: number; mine: boolean }[] | undefined;
  pinned?: boolean | undefined;
  starred?: boolean | undefined;
  forwarded?: boolean | undefined;
  readBy?: number | undefined;
  /** Set only on a message this phone is still sending, or could not send. */
  state?: "sending" | "failed" | undefined;
}

const time = (msg: { at: string }) => new Date(msg.at).getTime();

/**
 * Keeps every message seen so far and brings in a fresh page. A message the page no longer has, inside the span
 * the page covers, was removed on the server and goes; older ones loaded earlier stay.
 */
export function absorb(store: ChatMsg[], page: ChatMsg[]): ChatMsg[] {
  if (!page.length) return store;
  const fresh = new Map(page.map((msg) => [msg.id, msg]));
  const from = Math.min(...page.map(time));
  const kept = store.filter((msg) => !fresh.has(msg.id) && time(msg) < from);
  return [...kept, ...page].sort((a, b) => time(a) - time(b) || a.id.localeCompare(b.id));
}

/** Stored messages with the ones still leaving this phone after them; a message the server has is shown once. */
export function withPending(store: ChatMsg[], pending: ChatMsg[]): ChatMsg[] {
  const known = new Set(store.map((msg) => msg.id));
  return [...store, ...pending.filter((msg) => !known.has(msg.id))];
}

export type ChatRow = { kind: "day"; id: string; label: string } | { kind: "msg"; id: string; msg: ChatMsg; showName: boolean; tail: boolean };

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayLabel(at: string, now: Date): string {
  const day = new Date(at);
  if (sameDay(day, now)) return "Today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(day, yesterday)) return "Yesterday";
  const date = `${day.getDate()} ${MONTHS[day.getMonth()]}`;
  return day.getFullYear() === now.getFullYear() ? `${DAYS[day.getDay()]}, ${date}` : `${date} ${day.getFullYear()}`;
}

export function timeLabel(at: string): string {
  const day = new Date(at);
  return `${String(day.getHours()).padStart(2, "0")}:${String(day.getMinutes()).padStart(2, "0")}`;
}

/** When a conversation last spoke, as a chat list says it: the time today, then Yesterday, a weekday, a date. */
export function listTime(at: string, now: Date): string {
  const day = new Date(at);
  if (sameDay(day, now)) return timeLabel(at);
  const label = dayLabel(at, now);
  if (label === "Yesterday") return label;
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()) / 86_400_000);
  if (days < 7) return DAYS[day.getDay()] ?? label;
  return `${day.getDate()} ${MONTHS[day.getMonth()]}${day.getFullYear() === now.getFullYear() ? "" : ` ${day.getFullYear()}`}`;
}

/**
 * The conversation as list rows, newest first (the list is drawn upside down so it opens at the latest message):
 * a day heading above each day's first message, a name above the first of someone else's run, and a tail on the
 * last bubble of a run.
 */
export function chatRows(messages: ChatMsg[], now: Date): ChatRow[] {
  const rows: ChatRow[] = [];
  messages.forEach((msg, at) => {
    const before = messages[at - 1];
    const after = messages[at + 1];
    const day = new Date(msg.at);
    const newDay = !before || !sameDay(new Date(before.at), day);
    if (newDay) rows.push({ kind: "day", id: `day-${msg.id}`, label: dayLabel(msg.at, now) });
    const startsRun = newDay || before?.senderId !== msg.senderId || before?.kind === "system";
    const endsRun = !after || after.senderId !== msg.senderId || after.kind === "system" || !sameDay(new Date(after.at), day);
    rows.push({ kind: "msg", id: msg.id, msg, showName: startsRun && !msg.mine, tail: endsRun });
  });
  return rows.reverse();
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ""}${words[words.length - 1]?.[0] ?? ""}` : (words[0] ?? "").slice(0, 2);
  return letters.toUpperCase() || "?";
}

/** A steady number per name, for giving each person their own colour. */
export function tone(name: string, tones: number): number {
  let sum = 0;
  for (let at = 0; at < name.length; at += 1) sum = (sum * 31 + name.charCodeAt(at)) >>> 0;
  return tones > 0 ? sum % tones : 0;
}

export const RING_MS = 45_000;

/** Whether a running call should ring this phone: someone else's, just started, not already answered or declined. */
export function shouldRing(call: { id: string; mine: boolean; startedAt: string } | null | undefined, ctx: { now: number; handled: ReadonlySet<string>; inCall: boolean }): boolean {
  if (!call || call.mine || ctx.inCall || ctx.handled.has(call.id)) return false;
  const age = ctx.now - new Date(call.startedAt).getTime();
  return Number.isFinite(age) && age <= RING_MS;
}

export const unreadLabel = (count: number): string => (count > 99 ? "99+" : String(count));


/** A message put in place of its earlier self; one the list does not hold is left out. */
export const patch = (store: ChatMsg[], msg: ChatMsg): ChatMsg[] => store.map((each) => (each.id === msg.id ? msg : each));

/** How far the caller's own message got: still leaving, with the server, or read by everyone else in the chat. */
export function ticks(msg: ChatMsg, others: number): "sending" | "failed" | "sent" | "read" {
  if (msg.state) return msg.state;
  return others > 0 && (msg.readBy ?? 0) >= others ? "read" : "sent";
}

/** "Amina is writing…", as the web app says it. */
export function typingLine(names: string[]): string {
  const [first, second] = names;
  if (!first) return "";
  if (names.length === 1) return `${first} is writing…`;
  if (names.length === 2) return `${first} and ${second} are writing…`;
  return `${first} and ${names.length - 1} others are writing…`;
}

/** Seconds as a recording or a voice note shows them: 0:07, 12:40. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The name being typed after an "@" at the end of what is written, or null when nobody is being mentioned. */
export function mentionQuery(text: string): string | null {
  const found = /(?:^|\s)@([^\s@]{0,30})$/.exec(text);
  return found ? (found[1] ?? "") : null;
}

/** What is written with the name being typed completed. */
export const completeMention = (text: string, name: string): string => text.replace(/@([^\s@]{0,30})$/, `@${name} `);

/** What is sent: each "@Name" of a picked person becomes the stored form, so the web app links and notifies them. */
export function withMentions(text: string, picked: { id: string; name: string }[]): string {
  let out = text;
  for (const person of [...picked].sort((a, b) => b.name.length - a.name.length)) {
    out = out.split(`@${person.name}`).join(`@[${person.name}](${person.id})`);
  }
  return out;
}

/** When an event is, in words: "Sat 4 Jan, 14:00". */
export function eventWhen(at: string): string {
  const day = new Date(at);
  if (Number.isNaN(day.getTime())) return at;
  return `${DAYS[day.getDay()]?.slice(0, 3)} ${day.getDate()} ${MONTHS[day.getMonth()]}${day.getFullYear() === new Date().getFullYear() ? "" : ` ${day.getFullYear()}`}, ${timeLabel(at)}`;
}

export const percent = (votes: number, voters: number): number => (voters > 0 ? Math.round((votes / voters) * 100) : 0);


/* ───────────── Location, poll and event messages ───────────── */

export const LIVE_CHOICES = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 480, label: "8 hours" },
] as const;

/** Whether a live location is still being shared at this moment: the server said so and its time is not up. */
export function stillLive(place: ChatPlace | null | undefined, now: number): boolean {
  if (!place?.live || !place.liveUntil) return false;
  const until = new Date(place.liveUntil).getTime();
  return Number.isFinite(until) && until > now;
}

/** The line under a live location's map: "Live until 14:30", or that it ended. Null for an ordinary place. */
export function liveLine(place: ChatPlace, now: number): string | null {
  if (!place.liveUntil) return null;
  return stillLive(place, now) ? `Live until ${timeLabel(place.liveUntil)}` : "Live location ended";
}

/** "just now", "3 min ago", "2 h ago". */
export function ago(at: string | null | undefined, now: number): string {
  if (!at) return "";
  const minutes = Math.floor((now - new Date(at).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

/** Metres between two positions. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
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

/** When an event is, with its end: "Sat 4 Jan, 14:00 – 16:00", or both days when it ends on another one. */
export function eventRange(startsAt: string, endsAt: string | null | undefined): string {
  const from = eventWhen(startsAt);
  if (!endsAt) return from;
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) return from;
  return sameDay(start, end) ? `${from} – ${timeLabel(endsAt)}` : `${from} – ${eventWhen(endsAt)}`;
}

const calendarStamp = (at: string) => new Date(at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** A link that opens the phone's calendar with the event filled in; one without an end lasts an hour. */
export function calendarLink(event: Pick<ChatEvent, "name" | "description" | "startsAt" | "endsAt" | "location">): string {
  const end = event.endsAt ?? new Date(new Date(event.startsAt).getTime() + 3_600_000).toISOString();
  const parts = [`text=${encodeURIComponent(event.name)}`, `dates=${calendarStamp(event.startsAt)}/${calendarStamp(end)}`];
  if (event.location) parts.push(`location=${encodeURIComponent(event.location)}`);
  if (event.description) parts.push(`details=${encodeURIComponent(event.description)}`);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&${parts.join("&")}`;
}
