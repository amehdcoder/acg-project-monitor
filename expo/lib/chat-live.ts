// The sender's own live location, kept moving while the app is open. One watcher per message: asking twice does
// nothing, and it ends by itself when the time is up.
import { moveChatPlace } from "@/lib/api.gen";
import { type ChatPlace, metresBetween, stillLive } from "@/lib/chat-core";
import { followPosition } from "@/lib/location";

const MOVE_METRES = 15;
const MOVE_EVERY_MS = 15_000;

interface Share {
  at: { lat: number; lng: number };
  sentAt: number;
  stop: (() => void) | null;
  timer: ReturnType<typeof setTimeout>;
  over: boolean;
}
const shares = new Map<string, Share>();

function end(messageId: string) {
  const share = shares.get(messageId);
  if (!share) return;
  share.over = true;
  share.stop?.();
  clearTimeout(share.timer);
  shares.delete(messageId);
}

export function shareLive(messageId: string, place: ChatPlace): void {
  if (shares.has(messageId) || !stillLive(place, Date.now()) || !place.liveUntil) return;
  const share: Share = { at: { lat: place.lat, lng: place.lng }, sentAt: 0, stop: null, over: false, timer: setTimeout(() => end(messageId), Math.max(0, new Date(place.liveUntil).getTime() - Date.now())) };
  shares.set(messageId, share);
  void followPosition((fix) => {
    const now = Date.now();
    if (share.over || now - share.sentAt < MOVE_EVERY_MS || metresBetween(share.at, fix) < MOVE_METRES) return;
    share.sentAt = now;
    share.at = { lat: fix.lat, lng: fix.lng };
    // A missed update is made up by the next one.
    moveChatPlace({ messageId, lat: fix.lat, lng: fix.lng, ...(fix.accuracy === null ? {} : { accuracy: fix.accuracy }) }).catch(() => undefined);
  }).then((watch) => {
    if ("problem" in watch) return void end(messageId);
    if (share.over) watch.stop();
    else share.stop = watch.stop;
  });
}

/** Stops following on this phone; the screen tells the chat. */
export const endLive = end;
