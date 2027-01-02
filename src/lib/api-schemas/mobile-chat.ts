// The phone's Chat tab: the open project's chat groups, their messages and the call running in a group.
// Client-safe: schemas and pure helpers only.
import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });

/** The call running in a group. `video` is how it was started; each person still chooses their own camera. */
export const ChatCall = z.object({
  id: z.uuid(),
  video: z.boolean(),
  startedBy: z.uuid(),
  startedByName: z.string(),
  startedAt: Stamp,
  mine: z.boolean(),
});

export const ChatSummary = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  iconUrl: z.string().nullable(),
  official: z.boolean(),
  members: z.number().int(),
  unread: z.number().int(),
  last: z.object({ text: z.string(), senderName: z.string(), mine: z.boolean(), at: Stamp }).nullable(),
  call: ChatCall.nullable(),
});

export const ChatMessage = z.object({
  id: z.uuid(),
  senderId: z.uuid(),
  senderName: z.string(),
  mine: z.boolean(),
  /** What the bubble says, already worked out for polls, places, events and attachments. */
  text: z.string(),
  /** A short label when the message is more than words: "Poll", "Location", "Event", "Voice note", "File". */
  label: z.string().nullable(),
  /** A picture to show, readable for an hour. */
  imageUrl: z.string().nullable(),
  reply: z.object({ senderName: z.string(), text: z.string() }).nullable(),
  edited: z.boolean(),
  at: Stamp,
});

export const ChatMember = z.object({ id: z.uuid(), name: z.string(), avatarUrl: z.string().nullable(), admin: z.boolean(), me: z.boolean(), blocked: z.boolean() });

export const ChatDetail = z.object({
  chat: z.object({ id: z.uuid(), name: z.string(), iconUrl: z.string().nullable(), official: z.boolean(), member: z.boolean() }),
  me: z.object({ id: z.uuid(), name: z.string() }),
  members: z.array(ChatMember),
  messages: z.array(ChatMessage),
  /** True when older messages than the first one returned exist. */
  more: z.boolean(),
  call: ChatCall.nullable(),
});

export const IceServer = z.object({ urls: z.array(z.string()), username: z.string().optional(), credential: z.string().optional() });

export const ChatCallSetup = z.object({
  call: ChatCall,
  /** The name of the room every caller, web or phone, meets in. */
  room: z.string(),
  iceServers: z.array(IceServer),
  /** True when a relay is configured, so calls also connect across networks that block direct links. */
  relay: z.boolean(),
  me: z.object({ id: z.uuid(), name: z.string() }),
});

export const MESSAGE_MAX = 4000;
export const PAGE = 40;
/** A call nobody ended after this long is taken to be over. */
export const CALL_STALE_MS = 4 * 60 * 60 * 1000;

const clip = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** What a stored message reads as, and its label when it is more than words. Never throws on a malformed row. */
export function readable(row: { message_type: string; content: string; attachment_type: string | null; attachment_name: string | null }): { text: string; label: string | null } {
  const type = row.message_type;
  if (type === "poll" || type === "location" || type === "event") {
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(row.content);
      if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
    } catch {
      // Shown by its label alone.
    }
    const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string).trim() : "");
    if (type === "poll") return { text: text("question") || "A poll", label: "Poll" };
    if (type === "event") return { text: text("name") || "An event", label: "Event" };
    return { text: text("label") || text("address") || "A shared place", label: "Location" };
  }
  const kind = row.attachment_type ?? "";
  const words = row.content.trim();
  if (kind.startsWith("image/")) return { text: words, label: words ? null : "Photo" };
  if (kind.startsWith("audio/")) return { text: words || "Voice note", label: "Voice note" };
  if (kind.startsWith("video/")) return { text: words || row.attachment_name || "Video", label: "Video" };
  if (kind || row.attachment_name) return { text: words || row.attachment_name || "File", label: "File" };
  return { text: words, label: null };
}

/** One line for a chat list or a reply quote. */
export function preview(row: Parameters<typeof readable>[0]): string {
  const { text, label } = readable(row);
  return clip(label && label !== text ? (text ? `${label}: ${text}` : label) : text || label || "");
}

const STUN = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"];

/** The servers a call uses to find a path: public STUN always, and the project's relay when one is configured. */
export function iceServers(env: { urls?: string | undefined; username?: string | undefined; credential?: string | undefined }): { servers: z.infer<typeof IceServer>[]; relay: boolean } {
  const servers: z.infer<typeof IceServer>[] = [{ urls: STUN }];
  const urls = (env.urls ?? "").split(/[\s,]+/).filter((url) => /^turns?:/i.test(url));
  if (urls.length && env.username && env.credential) servers.push({ urls, username: env.username, credential: env.credential });
  return { servers, relay: servers.length > 1 };
}

export const fullName = (profile: { first_name?: string | null; last_name?: string | null } | null | undefined): string =>
  [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim() || "Team member";
