// The doorbell for chat: the server rings a chat group's members when its messages or its call change. The ring
// carries nothing; whoever hears it reads the chat again through the app's own operations. One line to the server
// is kept per chat however many screens listen.
import { supabase } from "../integrations/supabase/client";

export type BellEvent = "chat_changed" | "call_changed" | "read_changed" | "typing_changed" | "back";
type Listener = (event: BellEvent) => void;

interface Line {
  listeners: Set<Listener>;
  close: () => void;
}

const lines = new Map<string, Line>();

export function listenToChat(chatId: string, listener: Listener): () => void {
  let line = lines.get(chatId);
  if (!line) {
    const listeners = new Set<Listener>();
    const tell = (event: BellEvent) => listeners.forEach((each) => each(event));
    let joined = false;
    const channel = supabase
      .channel(`chat:${chatId}`, { config: { private: true } })
      .on("broadcast", { event: "chat_changed" }, () => tell("chat_changed"))
      .on("broadcast", { event: "call_changed" }, () => tell("call_changed"))
      .on("broadcast", { event: "read_changed" }, () => tell("read_changed"))
      .on("broadcast", { event: "typing_changed" }, () => tell("typing_changed"))
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        // Rings missed while the line was down are never replayed, so coming back counts as a ring.
        if (joined) tell("back");
        joined = true;
      });
    line = { listeners, close: () => void supabase.removeChannel(channel) };
    lines.set(chatId, line);
  }
  line.listeners.add(listener);
  const own = line;
  return () => {
    own.listeners.delete(listener);
    if (!own.listeners.size && lines.get(chatId) === own) {
      lines.delete(chatId);
      own.close();
    }
  };
}

export interface CallRoom {
  send: (signal: unknown) => void;
  leave: () => void;
}

/** The room a call's people exchange their connection details in; the web app's calls use the same one. */
export function joinCallRoom(room: string, onSignal: (signal: unknown) => void, onReady: () => void): CallRoom {
  let ready = false;
  const channel = supabase
    // Private: only members of the chat group may enter its call room.
    .channel(`webrtc-call-${room}`, { config: { private: true, broadcast: { self: false } } })
    .on("broadcast", { event: "signal" }, ({ payload }) => onSignal(payload))
    .subscribe((status) => {
      if (status !== "SUBSCRIBED" || ready) return;
      ready = true;
      onReady();
    });
  return {
    send: (signal) => void channel.send({ type: "broadcast", event: "signal", payload: signal }),
    leave: () => void supabase.removeChannel(channel),
  };
}
