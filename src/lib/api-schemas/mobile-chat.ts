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

/** One person as a small round picture. */
export const ChatFace = z.object({ name: z.string(), avatarUrl: z.string().nullable() });
export const ChatReaction = z.object({ emoji: z.string(), count: z.number().int(), mine: z.boolean() });
/** Anything attached to a message: `url` is readable for an hour, or null when the file can no longer be read. */
export const ChatFile = z.object({ url: z.string().nullable(), name: z.string(), mime: z.string(), kind: z.enum(["image", "audio", "video", "file"]) });
export const ChatPoll = z.object({
  question: z.string(),
  multiple: z.boolean(),
  /** How many people answered. */
  voters: z.number().int(),
  /** `faces` are up to three of the people who chose the option, latest first. */
  options: z.array(z.object({ text: z.string(), votes: z.number().int(), mine: z.boolean(), faces: z.array(ChatFace) })),
});
export const ChatPlace = z.object({
  lat: z.number(),
  lng: z.number(),
  label: z.string().nullable(),
  address: z.string().nullable(),
  /** How close the position is, in metres. */
  accuracy: z.number().nullable(),
  /** Set on a live location: when it stops by itself. */
  liveUntil: z.string().nullable(),
  /** True while the sender is still sharing where they are. */
  live: z.boolean(),
  /** When the position last moved. */
  updatedAt: z.string().nullable(),
});
export const RSVP = ["going", "maybe", "no"] as const;
export const ChatEvent = z.object({
  name: z.string(),
  description: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  location: z.string().nullable(),
  going: z.number().int(),
  maybe: z.number().int(),
  no: z.number().int(),
  mine: z.enum(RSVP).nullable(),
  /** True once the person who made the event called it off. */
  cancelled: z.boolean(),
  /** Up to three of the people going, latest first. */
  faces: z.array(ChatFace),
});

export const ChatMessage = z.object({
  id: z.uuid(),
  senderId: z.uuid(),
  senderName: z.string(),
  mine: z.boolean(),
  /** What the bubble says, already worked out for polls, places, events and attachments; mentions read "@Name". */
  text: z.string(),
  /** A short label when the message is more than words: "Poll", "Location", "Event", "Voice note", "File". */
  label: z.string().nullable(),
  /** A picture to show, readable for an hour. */
  imageUrl: z.string().nullable(),
  reply: z.object({ senderName: z.string(), text: z.string() }).nullable(),
  edited: z.boolean(),
  at: Stamp,
  /** "system" is a notice nobody wrote, such as a call summary. */
  kind: z.enum(["text", "poll", "location", "event", "system"]),
  replyToId: z.uuid().nullable(),
  file: ChatFile.nullable(),
  poll: ChatPoll.nullable(),
  place: ChatPlace.nullable(),
  event: ChatEvent.nullable(),
  reactions: z.array(ChatReaction),
  pinned: z.boolean(),
  starred: z.boolean(),
  forwarded: z.boolean(),
  /** On the caller's own message: how many other members have read it. */
  readBy: z.number().int(),
});

export const ChatMember = z.object({ id: z.uuid(), name: z.string(), avatarUrl: z.string().nullable(), admin: z.boolean(), me: z.boolean(), blocked: z.boolean() });

export const ChatDetail = z.object({
  chat: z.object({
    id: z.uuid(),
    name: z.string(),
    iconUrl: z.string().nullable(),
    official: z.boolean(),
    member: z.boolean(),
    description: z.string().nullable(),
    /** True when the caller may pin messages and remove anyone's message. */
    admin: z.boolean(),
  }),
  me: z.object({ id: z.uuid(), name: z.string() }),
  members: z.array(ChatMember),
  messages: z.array(ChatMessage),
  /** True when older messages than the first one returned exist. */
  more: z.boolean(),
  call: ChatCall.nullable(),
  /** Pinned messages, newest first. */
  pinned: z.array(ChatMessage),
});

/** The longest a live location is shared: eight hours, as the choices offered are 15 minutes, 1 hour and 8 hours. */
export const LIVE_MAX_MINUTES = 480;

/** What a new message may carry besides words. */
export const ChatAttachmentIn = z.object({ path: z.string().min(3).max(300), mime: z.string().trim().min(3).max(120), name: z.string().trim().min(1).max(200) });
export const ChatPollIn = z.object({ question: z.string().trim().min(1).max(300), options: z.array(z.string().trim().min(1).max(120)).min(2).max(12), multiple: z.boolean() });
export const ChatPlaceIn = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().nonnegative().optional(), label: z.string().trim().max(120).optional(), liveMinutes: z.number().int().min(1).max(LIVE_MAX_MINUTES).optional() });
export const ChatEventIn = z.object({ name: z.string().trim().min(1).max(160), description: z.string().trim().max(1000).optional(), startsAt: Stamp, endsAt: Stamp.optional(), location: z.string().trim().max(200).optional() });

export const MAX_CHAT_FILE_BYTES = 50 * 1024 * 1024;
export const REACTIONS = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}"] as const;

const ENDINGS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3", "audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "video/mp4": "mp4", "video/quicktime": "mov", "application/pdf": "pdf" };
/** The ending a stored chat file gets: the type's own, else the name's when it is a plain one. */
export function chatFileEnding(name: string, mime: string): string {
  const known = ENDINGS[mime.split(";")[0]?.trim().toLowerCase() ?? ""];
  if (known) return known;
  const ending = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]?.toLowerCase();
  return ending ?? "bin";
}
export const fileKind = (mime: string | null): "image" | "audio" | "video" | "file" => ((mime ?? "").startsWith("image/") ? "image" : (mime ?? "").startsWith("audio/") ? "audio" : (mime ?? "").startsWith("video/") ? "video" : "file");

/** Mentions are stored as "@[Name](id)"; people read "@Name". */
export const plainMentions = (text: string): string => text.replace(/@\[([^\]]+)\]\(([^)]+)\)/g, "@$1");
/** Who a stored message mentions. */
export const mentionIds = (text: string): string[] => [...text.matchAll(/@\[[^\]]+\]\(([0-9a-f-]{36})\)/gi)].map((found) => found[1] as string);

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
  const words = plainMentions(row.content).trim();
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

/** How long a "writing…" mark counts after it was last set. */
export const TYPING_MS = 8000;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** A stored place as the phone shows it: a live one is live until its time is up or its sender stopped it. */
export function placeOf(data: Record<string, unknown>, now: number): z.infer<typeof ChatPlace> | null {
  const lat = data["lat"];
  const lng = data["lng"];
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const liveUntil = text(data["liveUntil"]);
  const until = liveUntil ? new Date(liveUntil).getTime() : Number.NaN;
  return {
    lat,
    lng,
    label: text(data["label"]),
    address: text(data["address"]),
    accuracy: typeof data["accuracy"] === "number" && Number.isFinite(data["accuracy"]) ? data["accuracy"] : null,
    liveUntil: Number.isFinite(until) ? liveUntil : null,
    live: Number.isFinite(until) && until > now && !text(data["liveEnded"]),
    updatedAt: text(data["updatedAt"]),
  };
}

/** What is stored for a new place; a live one carries when it stops. */
export function placeContent(place: z.infer<typeof ChatPlaceIn>, now: number): string {
  return JSON.stringify({
    kind: "location",
    lat: place.lat,
    lng: place.lng,
    ...(place.label ? { label: place.label } : {}),
    ...(place.accuracy === undefined ? {} : { accuracy: Math.round(place.accuracy) }),
    ...(place.liveMinutes ? { liveUntil: new Date(now + place.liveMinutes * 60_000).toISOString(), updatedAt: new Date(now).toISOString() } : {}),
  });
}

/** What is stored for an event; an end that is not after the start is left out. */
export function eventContent(event: z.infer<typeof ChatEventIn>, kept: Record<string, unknown> = {}): string {
  const ends = event.endsAt && new Date(event.endsAt).getTime() > new Date(event.startsAt).getTime() ? event.endsAt : null;
  const { description: _d, location: _l, endsAt: _e, ...rest } = kept;
  return JSON.stringify({
    ...rest,
    kind: "event",
    name: event.name,
    startsAt: event.startsAt,
    ...(ends ? { endsAt: ends } : {}),
    ...(event.description ? { description: event.description } : {}),
    ...(event.location ? { location: event.location } : {}),
  });
}

/** What a forwarded copy stores: a live location becomes the place it was at, since the new sender is not sharing theirs. */
export function forwardContent(type: string, content: string): string {
  if (type !== "location") return content;
  try {
    const data = JSON.parse(content) as Record<string, unknown>;
    if (!data || typeof data !== "object") return content;
    const { liveUntil: _u, liveEnded: _e, updatedAt: _a, ...rest } = data;
    return JSON.stringify(rest);
  } catch {
    return content;
  }
}
