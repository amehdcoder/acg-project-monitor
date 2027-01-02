// The open project's chats, shared by the Chat tab, its badge and the incoming-call screen.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { getChat, listChats, type ListChatsOutput } from "./api.gen";
import { type BellEvent, listenToChat } from "./chat-bell";
import { RING_MS, shouldRing } from "./chat-core";
import { useProject } from "./project";
import { useSaved, type Saved } from "./saved";
import { writeJson } from "./storage";

export type Chat = ListChatsOutput["chats"][number];
export interface IncomingCall {
  chat: Chat;
  call: NonNullable<Chat["call"]>;
}

interface ChatState {
  /** False on a phone that joined with a project code: chat belongs to accounts. */
  enabled: boolean;
  list: Saved<ListChatsOutput>;
  chats: Chat[];
  unread: number;
  incoming: IncomingCall | null;
  /** Stops a call from ringing here: answered, declined or left. */
  settle: (callId: string) => void;
  /** Told by the call screen, so a second call does not ring over the one in progress. */
  setInCall: (inCall: boolean) => void;
}

const ChatContext = createContext<ChatState | null>(null);
const NONE: Chat[] = [];

export function ChatProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const { current } = useProject();
  const projectId = enabled ? (current?.id ?? null) : null;
  const list = useSaved(projectId ? `chats:${projectId}` : null, () => listChats({ projectId: projectId as string }));
  const chats = projectId ? (list.data?.chats ?? NONE) : NONE;

  const refresh = list.refresh;
  const ids = useMemo(() => chats.map((chat) => chat.id).sort().join(","), [chats]);
  useEffect(() => {
    if (!ids) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ring = (event: BellEvent) => {
      // Someone writing, or reading, changes nothing the list shows.
      if (event === "typing_changed" || event === "read_changed") return;
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 150);
    };
    const stops = ids.split(",").map((id) => listenToChat(id, ring));
    return () => {
      clearTimeout(timer);
      stops.forEach((stop) => stop());
    };
  }, [ids, refresh]);

  // Each conversation is read ahead and kept on the phone as soon as the list knows it has something new, so
  // opening one shows its messages at once instead of waiting for the network.
  const ahead = useRef(new Map<string, string>());
  useEffect(() => {
    if (!projectId) return;
    let stopped = false;
    void (async () => {
      for (const chat of chats.slice(0, 12)) {
        const stamp = `${chat.last?.at ?? ""}|${chat.unread}`;
        if (ahead.current.get(chat.id) === stamp) continue;
        ahead.current.set(chat.id, stamp);
        try {
          const detail = await getChat({ id: chat.id });
          if (stopped) return;
          await writeJson(`saved:chat:${chat.id}`, detail);
        } catch {
          ahead.current.delete(chat.id);
          return;
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, [projectId, chats]);

  const handled = useRef(new Set<string>());
  const [inCall, setInCall] = useState(false);
  const [, redraw] = useState(0);
  const settle = useCallback((callId: string) => {
    handled.current.add(callId);
    redraw((n) => n + 1);
  }, []);

  const now = Date.now();
  const ringing = chats.find((chat) => shouldRing(chat.call, { now, handled: handled.current, inCall }));
  const incoming = useMemo(() => (ringing?.call ? { chat: ringing, call: ringing.call } : null), [ringing]);
  // A call nobody answers stops ringing by itself.
  const startedAt = incoming?.call.startedAt;
  const incomingId = incoming?.call.id;
  useEffect(() => {
    if (!startedAt || !incomingId) return;
    const left = RING_MS - (Date.now() - new Date(startedAt).getTime());
    const timer = setTimeout(() => settle(incomingId), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [startedAt, incomingId, settle]);

  const unread = useMemo(() => chats.reduce((sum, chat) => sum + chat.unread, 0), [chats]);
  const value = useMemo(() => ({ enabled, list, chats, unread, incoming, settle, setInCall }), [enabled, list, chats, unread, incoming, settle]);
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChats(): ChatState {
  const state = useContext(ChatContext);
  if (!state) throw new Error("useChats needs ChatProvider above it");
  return state;
}
