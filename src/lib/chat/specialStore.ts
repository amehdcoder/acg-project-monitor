// Saving a change to a poll, location or event message in a project chat, and sharing a live location while this
// page is open. The sender's own row is updated, so the chat's access rules decide; everyone else sees the change
// through the chat's live updates.
import { supabase } from "@/integrations/supabase/client";
import { isLive, type LocationPayload, metresBetween, type SpecialPayload } from "@/components/ProjectChat/specialMessages";

export async function saveSpecial(messageId: string, payload: SpecialPayload): Promise<void> {
  const { data, error } = await supabase.from("chat_messages").update({ content: JSON.stringify(payload) }).eq("id", messageId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("This message could not be changed.");
}

/** Marks the sender as going to the event they just made, as WhatsApp does. */
export async function answerOwnEvent(messageId: string, userId: string): Promise<void> {
  await supabase.from("chat_event_rsvps").upsert({ message_id: messageId, user_id: userId, status: "going" }, { onConflict: "message_id,user_id" });
}

const MOVE_METRES = 15;
const MOVE_EVERY_MS = 15_000;

interface Share {
  payload: LocationPayload;
  watch: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  sentAt: number;
}
const shares = new Map<string, Share>();

function end(messageId: string) {
  const share = shares.get(messageId);
  if (!share) return;
  if (share.watch !== null) navigator.geolocation.clearWatch(share.watch);
  if (share.timer) clearTimeout(share.timer);
  shares.delete(messageId);
}

/**
 * Keeps the sender's own live location moving while this page is open. Asking twice for one message does nothing,
 * so a message drawn again never starts a second watcher; it ends by itself when the time is up.
 */
export function shareLive(messageId: string, payload: LocationPayload): void {
  if (typeof navigator === "undefined" || !navigator.geolocation) return;
  if (shares.has(messageId) || !isLive(payload, Date.now())) return;
  const share: Share = { payload, watch: null, timer: null, sentAt: 0 };
  shares.set(messageId, share);
  share.timer = setTimeout(() => end(messageId), Math.max(0, new Date(payload.liveUntil as string).getTime() - Date.now()));
  share.watch = navigator.geolocation.watchPosition(
    (fix) => {
      const held = shares.get(messageId);
      if (!held) return;
      const here = { lat: fix.coords.latitude, lng: fix.coords.longitude };
      const now = Date.now();
      if (now - held.sentAt < MOVE_EVERY_MS || metresBetween(held.payload, here) < MOVE_METRES) return;
      held.sentAt = now;
      held.payload = { ...held.payload, ...here, accuracy: Math.round(fix.coords.accuracy ?? 0), updatedAt: new Date(now).toISOString() };
      // A missed update is made up by the next one.
      void saveSpecial(messageId, held.payload).catch(() => undefined);
    },
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 10_000 },
  );
}

/** Stops sharing now, for everyone. */
export async function stopLive(messageId: string, payload: LocationPayload): Promise<LocationPayload> {
  const latest = shares.get(messageId)?.payload ?? payload;
  end(messageId);
  const next = { ...latest, liveEnded: new Date().toISOString() };
  await saveSpecial(messageId, next);
  return next;
}
