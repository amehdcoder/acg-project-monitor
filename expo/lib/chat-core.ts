// What the Chat tab shows and in which order. Pure: no React, no network, no clock of its own.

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
    const startsRun = newDay || before?.senderId !== msg.senderId;
    const endsRun = !after || after.senderId !== msg.senderId || !sameDay(new Date(after.at), day);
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
