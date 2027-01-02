import * as Crypto from "expo-crypto";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Bubble, type BubbleActions } from "@/components/chat/bubble";
import { EventDetailSheet, LocationSheet, type NewPlace, PlaceSheet, VotesSheet } from "@/components/chat/extras";
import { ActionsSheet, type Attach, AttachSheet, EventSheet, ForwardSheet, Icon, InfoSheet, MembersSheet, type MessageAction, type NewEvent, PollSheet, SearchSheet, Sheet, SheetRow } from "@/components/chat/sheets";
import { ChatAvatar } from "@/components/chat-avatar";
import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  answerChatEvent,
  blockChatMember,
  changeChatEvent,
  deleteChatMessage,
  editChatMessage,
  flagChatMessage,
  forwardChatMessage,
  getChat,
  getChatTyping,
  markChatRead,
  moveChatPlace,
  reactToChatMessage,
  reportChatMessage,
  sendChatMessage,
  setChatTyping,
  unblockChatMember,
  voteChatPoll,
} from "@/lib/api.gen";
import { useChats } from "@/lib/chat";
import { listenToChat } from "@/lib/chat-bell";
import { endLive, shareLive } from "@/lib/chat-live";
import { absorb, chatRows, type ChatMsg, completeMention, mentionQuery, patch, type Rsvp, typingLine, withMentions, withPending } from "@/lib/chat-core";
import { type Outgoing, previewUri, storeChatFile } from "@/lib/chat-send";
import { copyAvailable, copyText, Voice } from "@/lib/chat-voice";
import { addFiles, addPhoto, addVideo, type FilesResult } from "@/lib/files";
import { tick } from "@/lib/haptics";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { callColors, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const REASONS = ["Spam or unwanted messages", "Abusive or harmful", "Private information shared", "Something else"];
const MAX_FILE = 50 * 1024 * 1024;
const TYPING_EVERY = 3000;
const TYPING_SHOWN = 8000;

const union = (a: ChatMsg[], b: ChatMsg[]) => [...new Map([...a, ...b].map((msg) => [msg.id, msg])).values()].sort((x, y) => new Date(x.at).getTime() - new Date(y.at).getTime() || x.id.localeCompare(y.id));

/** What a message still leaving this phone carries, kept so a failed one can be sent again as it was. */
interface Job {
  text: string;
  replyToId?: string | undefined;
  out?: Outgoing | undefined;
  poll?: { question: string; options: string[]; multiple: boolean } | undefined;
  place?: NewPlace | undefined;
  event?: NewEvent | undefined;
}

/** One conversation: the latest messages at the bottom, a field to write in, and voice and video calls at the top. */
export default function ConversationScreen() {
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const id = params.id;
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const chats = useChats();
  const detail = useSaved(`chat:${id}`, () => getChat({ id }));
  const [store, setStore] = useState<ChatMsg[]>([]);
  const [pending, setPending] = useState<ChatMsg[]>([]);
  const [more, setMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [editing, setEditing] = useState<ChatMsg | null>(null);
  const [picked, setPicked] = useState<ChatMsg | null>(null);
  const [reporting, setReporting] = useState<ChatMsg | null>(null);
  const [forwarding, setForwarding] = useState<ChatMsg | null>(null);
  const [infoFor, setInfoFor] = useState<ChatMsg | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  // A message opened in a sheet is kept by its id, so the sheet shows it as it is now.
  const [mapFor, setMapFor] = useState<string | null>(null);
  const [votesFor, setVotesFor] = useState<string | null>(null);
  const [eventFor, setEventFor] = useState<string | null>(null);
  const [eventEdit, setEventEdit] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<"search" | "starred" | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [typing, setTyping] = useState<string[]>([]);
  const [lit, setLit] = useState<string | null>(null);
  const [away, setAway] = useState(false);
  const [busy, setBusy] = useState(false);
  const jobs = useRef(new Map<string, Job>());
  const mentions = useRef<{ id: string; name: string }[]>([]);
  const removed = useRef(new Set<string>());
  const gotFirst = useRef(false);
  const list = useRef<FlatList<ReturnType<typeof chatRows>[number]>>(null);

  const data = detail.data;
  useEffect(() => {
    if (!data) return;
    setStore((held) => absorb(held, data.messages).filter((msg) => !removed.current.has(msg.id)));
    if (!gotFirst.current) {
      gotFirst.current = true;
      setMore(data.more);
    }
  }, [data]);

  // The chat rings when a message, a reaction, a vote, a read mark or a call changes: read it again then. Someone
  // starting or stopping to write asks only who is writing.
  const refresh = detail.refresh;
  const readTyping = useCallback(() => {
    getChatTyping({ chatId: id }).then(
      (answer) => setTyping(answer.names),
      () => undefined,
    );
  }, [id]);
  useEffect(
    () =>
      listenToChat(id, (event) => {
        if (event === "typing_changed") readTyping();
        else void refresh();
      }),
    [id, refresh, readTyping],
  );
  // A mark left behind by a phone that lost its signal fades by itself.
  useEffect(() => {
    if (!typing.length) return;
    const timer = setTimeout(() => setTyping([]), TYPING_SHOWN);
    return () => clearTimeout(timer);
  }, [typing]);

  // Opening a chat, or a message arriving while it is open, marks it read, as on the web.
  const latestOther = useMemo(() => [...(data?.messages ?? [])].reverse().find((msg) => !msg.mine)?.id ?? null, [data]);
  const refreshList = chats.list.refresh;
  useEffect(() => {
    if (!latestOther) return;
    markChatRead({ chatId: id }).then(
      () => refreshList(),
      () => undefined,
    );
  }, [id, latestOther, refreshList]);

  // Telling the chat that this person is writing, at most every few seconds, and that they stopped.
  const toldTyping = useRef(0);
  const tellTyping = useCallback(
    (on: boolean) => {
      const now = Date.now();
      if (on && now - toldTyping.current < TYPING_EVERY) return;
      if (!on && !toldTyping.current) return;
      toldTyping.current = on ? now : 0;
      setChatTyping({ chatId: id, typing: on }).catch(() => undefined);
    },
    [id],
  );
  useEffect(() => () => tellTyping(false), [tellTyping]);

  // The person's own live locations keep moving for as long as the app is open.
  useEffect(() => {
    for (const msg of store) if (msg.mine && msg.place?.live) shareLive(msg.id, msg.place);
  }, [store]);
  const held = (msgId: string | null) => (msgId ? (store.find((msg) => msg.id === msgId) ?? null) : null);

  const rows = useMemo(() => chatRows(withPending(store, pending), new Date()), [store, pending]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const title = data?.chat.name ?? params.name ?? "Chat";
  const member = data?.chat.member ?? true;
  const admin = data?.chat.admin ?? false;
  const people = data?.members.length ?? 0;
  const others = Math.max(0, people - 1);
  const group = people !== 2;
  const pinned = data?.pinned[0] ?? null;

  const deliver = useCallback(
    async (msg: ChatMsg) => {
      const job = jobs.current.get(msg.id);
      if (!job) return;
      setPending((held) => held.map((each) => (each.id === msg.id ? { ...each, state: "sending" } : each)));
      try {
        const attachment = job.out ? await storeChatFile(id, job.out) : undefined;
        const saved = await sendChatMessage({
          id,
          messageId: msg.id,
          text: job.text,
          ...(job.replyToId ? { replyToId: job.replyToId } : {}),
          ...(attachment ? { attachment } : {}),
          ...(job.poll ? { poll: job.poll } : {}),
          ...(job.place ? { place: job.place } : {}),
          ...(job.event ? { event: job.event } : {}),
        });
        setStore((held) => union(held, [saved]));
        setPending((held) => held.filter((each) => each.id !== msg.id));
        jobs.current.delete(msg.id);
        void refreshList();
      } catch {
        setPending((held) => held.map((each) => (each.id === msg.id ? { ...each, state: "failed" } : each)));
      }
    },
    [id, refreshList],
  );

  /** Shows the message at once and sends it behind. */
  const queue = (job: Job, shown: Partial<ChatMsg>) => {
    if (!data) return;
    tick();
    const msg: ChatMsg = {
      id: Crypto.randomUUID(),
      senderId: data.me.id,
      senderName: data.me.name,
      mine: true,
      text: job.text,
      label: null,
      imageUrl: null,
      reply: replyTo ? { senderName: replyTo.senderName, text: replyTo.text || replyTo.label || "" } : null,
      edited: false,
      at: new Date().toISOString(),
      kind: "text",
      state: "sending",
      ...shown,
    };
    jobs.current.set(msg.id, { ...job, ...(replyTo ? { replyToId: replyTo.id } : {}) });
    setPending((held) => [...held, msg]);
    setReplyTo(null);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    void deliver(msg);
  };

  const send = () => {
    const text = draft.trim();
    if (!text || !data || busy) return;
    const stored = withMentions(text, mentions.current);
    tellTyping(false);
    setDraft("");
    mentions.current = [];
    if (editing) {
      const target = editing;
      setEditing(null);
      if (text === target.text) return;
      setStore((held) => patch(held, { ...target, text, edited: true }));
      editChatMessage({ messageId: target.id, text: stored }).then(
        (saved) => setStore((held) => patch(held, saved)),
        () => {
          setStore((held) => patch(held, target));
          toast.show({ message: "The change could not be saved. Check your connection." });
        },
      );
      return;
    }
    queue({ text: stored }, { text });
  };

  const sendFile = (out: Outgoing, label: string) => {
    if (out.file.size > MAX_FILE) {
      toast.show({ message: `${out.file.name} is larger than 50 MB and cannot be sent.` });
      return;
    }
    const kind = out.file.mime.startsWith("image/") ? "image" : out.file.mime.startsWith("audio/") ? "audio" : out.file.mime.startsWith("video/") ? "video" : "file";
    const local = previewUri(out);
    queue({ text: "", out }, { text: kind === "image" ? "" : out.file.name, label, imageUrl: local, file: { url: null, name: out.file.name, mime: out.file.mime, kind } });
  };

  const attach = async (what: Attach) => {
    setAttachOpen(false);
    if (what === "poll") return setPollOpen(true);
    if (what === "event") return setEventOpen(true);
    if (what === "place") return setPlaceOpen(true);
    setBusy(true);
    try {
      const result: FilesResult = what === "camera" ? await addPhoto("camera") : what === "library" ? await addPhoto("library") : what === "video" ? await addVideo() : await addFiles(["*/*"]);
      if ("cancelled" in result) return;
      if ("problem" in result) return void toast.show({ message: result.problem });
      for (const file of result.files) sendFile({ file }, file.mime.startsWith("image/") ? "Photo" : file.mime.startsWith("video/") ? "Video" : "File");
    } finally {
      setBusy(false);
    }
  };

  const loadOlder = useCallback(async (): Promise<boolean> => {
    const first = store[0];
    if (!more || loadingOlder || !first) return false;
    setLoadingOlder(true);
    try {
      const page = await getChat({ id, before: first.at });
      setStore((held) => union(page.messages, held));
      setMore(page.more);
      return page.messages.length > 0;
    } catch {
      // Scrolling up again asks once more.
      return false;
    } finally {
      setLoadingOlder(false);
    }
  }, [id, more, loadingOlder, store]);

  /** Goes to a message and lights it for a moment; one further back is fetched first. */
  const reveal = useCallback(
    async (target: ChatMsg) => {
      const find = () => rowsRef.current.findIndex((row) => row.id === target.id);
      let index = find();
      if (index < 0) {
        // Not on the phone yet: bring in the page that holds it.
        try {
          const page = await getChat({ id, before: new Date(new Date(target.at).getTime() + 1).toISOString() });
          setStore((held) => union(page.messages, held));
          await new Promise<void>((done) => setTimeout(() => done(), 120));
          index = find();
        } catch {
          index = -1;
        }
      }
      if (index < 0) return void toast.show({ message: "That message is no longer in this chat." });
      list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
      setLit(target.id);
      setTimeout(() => setLit((was) => (was === target.id ? null : was)), 1800);
    },
    [id, toast],
  );

  /** Changes a message on screen at once, then takes the server's version; a refusal puts the old one back. */
  const change = (msg: ChatMsg, next: ChatMsg, run: () => Promise<ChatMsg>, problem: string) => {
    tick();
    setStore((held) => patch(held, next));
    run().then(
      (saved) => setStore((held) => patch(held, saved)),
      () => {
        setStore((held) => patch(held, msg));
        toast.show({ message: problem });
      },
    );
  };

  const react = (msg: ChatMsg, emoji: string | null) => {
    const kept = (msg.reactions ?? []).map((each) => (each.mine ? { ...each, count: each.count - 1, mine: false } : each)).filter((each) => each.count > 0);
    const found = emoji ? kept.find((each) => each.emoji === emoji) : undefined;
    const reactions = !emoji ? kept : found ? kept.map((each) => (each === found ? { ...each, count: each.count + 1, mine: true } : each)) : [...kept, { emoji, count: 1, mine: true }];
    change(msg, { ...msg, reactions }, () => reactToChatMessage({ messageId: msg.id, emoji }), "Your reaction could not be saved. Check your connection.");
  };

  const vote = (msg: ChatMsg, option: number, on: boolean) => {
    const poll = msg.poll;
    if (!poll) return;
    const had = poll.options.some((each) => each.mine);
    const options = poll.options.map((each, at) => {
      if (at === option) return { ...each, mine: on, votes: each.votes + (on ? 1 : -1) };
      return on && !poll.multiple && each.mine ? { ...each, mine: false, votes: each.votes - 1 } : each;
    });
    const has = options.some((each) => each.mine);
    change(msg, { ...msg, poll: { ...poll, options, voters: poll.voters + (has ? 1 : 0) - (had ? 1 : 0) } }, () => voteChatPoll({ messageId: msg.id, option, on }), "Your answer could not be saved. Check your connection.");
  };

  const answer = (msg: ChatMsg, status: Rsvp | null) => {
    const event = msg.event;
    if (!event) return;
    const next = { ...event, mine: status };
    const was = event.mine as Rsvp | null;
    if (was === "going" || was === "maybe" || was === "no") next[was] = Math.max(0, next[was] - 1);
    if (status) next[status] += 1;
    change(msg, { ...msg, event: next }, () => answerChatEvent({ messageId: msg.id, status }), "Your answer could not be saved. Check your connection.");
  };

  const sendPlace = (place: NewPlace) => {
    setPlaceOpen(false);
    const now = Date.now();
    queue(
      { text: "", place },
      {
        kind: "location",
        label: "Location",
        text: place.label ?? "A shared place",
        place: {
          lat: place.lat,
          lng: place.lng,
          label: place.label ?? null,
          address: null,
          accuracy: place.accuracy ?? null,
          liveUntil: place.liveMinutes ? new Date(now + place.liveMinutes * 60_000).toISOString() : null,
          live: !!place.liveMinutes,
          updatedAt: place.liveMinutes ? new Date(now).toISOString() : null,
        },
      },
    );
  };

  const stopLive = (msg: ChatMsg) => {
    if (!msg.place) return;
    endLive(msg.id);
    change(msg, { ...msg, place: { ...msg.place, live: false } }, () => moveChatPlace({ messageId: msg.id, stop: true }), "Sharing could not be stopped. Check your connection and try again.");
  };

  const editEvent = (msg: ChatMsg, event: NewEvent) => {
    if (!msg.event) return;
    change(
      msg,
      { ...msg, text: event.name, event: { ...msg.event, name: event.name, description: event.description ?? null, startsAt: event.startsAt, endsAt: event.endsAt ?? null, location: event.location ?? null } },
      () => changeChatEvent({ messageId: msg.id, event }),
      "The event could not be changed. Check your connection.",
    );
  };

  const cancelEvent = (msg: ChatMsg) => {
    if (!msg.event) return;
    change(msg, { ...msg, event: { ...msg.event, cancelled: true } }, () => changeChatEvent({ messageId: msg.id, cancelled: true }), "The event could not be cancelled. Check your connection.");
  };

  const remove = (msg: ChatMsg) => {
    removed.current.add(msg.id);
    setStore((held) => held.filter((each) => each.id !== msg.id));
    // Removed for everyone a moment later, so a slip can still be taken back.
    const timer = setTimeout(() => {
      deleteChatMessage({ messageId: msg.id }).then(
        () => void refreshList(),
        () => {
          removed.current.delete(msg.id);
          setStore((held) => union(held, [msg]));
          toast.show({ message: "The message could not be deleted. Check your connection." });
        },
      );
    }, 5000);
    toast.show({
      message: "Message deleted",
      duration: 5000,
      action: {
        label: "Undo",
        onPress: () => {
          clearTimeout(timer);
          removed.current.delete(msg.id);
          setStore((held) => union(held, [msg]));
        },
      },
    });
  };

  const block = async (userId: string, name: string, on: boolean) => {
    try {
      await (on ? blockChatMember({ userId }) : unblockChatMember({ userId }));
      if (on) setStore((held) => held.filter((each) => each.senderId !== userId));
      await Promise.all([refresh(), refreshList()]);
      toast.show(
        on
          ? { message: `${name} blocked`, action: { label: "Undo", onPress: () => void unblockChatMember({ userId }).then(() => Promise.all([refresh(), refreshList()]), () => undefined) } }
          : { message: `${name} unblocked` },
      );
    } catch {
      toast.show({ message: on ? "Could not block. Check your connection." : "Could not unblock. Check your connection." });
    }
  };

  const report = async (msg: ChatMsg, reason: string) => {
    setReporting(null);
    try {
      await reportChatMessage({ messageId: msg.id, reason });
      toast.show({ message: "Reported to the administrators", symbol: "checkmark.circle.fill" });
    } catch {
      toast.show({ message: "Could not send the report. Check your connection." });
    }
  };

  const act = (action: MessageAction) => {
    const msg = picked;
    setPicked(null);
    if (!msg) return;
    if (action === "reply") {
      setEditing(null);
      setReplyTo(msg);
    } else if (action === "copy") {
      void copyText(msg.text).then((done) => toast.show({ message: done ? "Copied" : "Could not copy that message." }));
    } else if (action === "forward") {
      setForwarding(msg);
    } else if (action === "star") {
      change(msg, { ...msg, starred: !msg.starred }, () => flagChatMessage({ messageId: msg.id, star: !msg.starred }), "The star could not be saved. Check your connection.");
    } else if (action === "pin") {
      change(msg, { ...msg, pinned: !msg.pinned }, () => flagChatMessage({ messageId: msg.id, pin: !msg.pinned }).then((saved) => (void refresh(), saved)), "The message could not be pinned. Check your connection.");
    } else if (action === "edit") {
      setReplyTo(null);
      setEditing(msg);
      setDraft(msg.text);
      mentions.current = (data?.members ?? []).filter((each) => msg.text.includes(`@${each.name}`)).map((each) => ({ id: each.id, name: each.name }));
    } else if (action === "info") {
      setInfoFor(msg);
    } else if (action === "delete") {
      remove(msg);
    } else if (action === "report") {
      setReporting(msg);
    } else if (action === "block") {
      void block(msg.senderId, msg.senderName, true);
    }
  };

  const forward = (to: { id: string; name: string }) => {
    const msg = forwarding;
    setForwarding(null);
    if (!msg) return;
    forwardChatMessage({ messageId: msg.id, chatId: to.id, newId: Crypto.randomUUID() }).then(
      (saved) => {
        if (to.id === id) setStore((held) => union(held, [saved]));
        void refreshList();
        toast.show({ message: `Forwarded to ${to.name}`, symbol: "checkmark.circle.fill" });
      },
      () => toast.show({ message: "The message could not be forwarded. Check your connection." }),
    );
  };

  const actions: BubbleActions = {
    onHold: (msg) => {
      tick();
      setPicked(msg);
    },
    onRetry: (msg) => void deliver(msg),
    onPicture: (msg) => setViewing(msg.imageUrl ?? null),
    onVote: vote,
    onAnswer: answer,
    onReact: react,
    onPlace: (msg) => setMapFor(msg.id),
    onStopLive: stopLive,
    onVotes: (msg) => setVotesFor(msg.id),
    onEvent: (msg) => setEventFor(msg.id),
  };

  const call = (video: boolean, joining = false) => router.push({ pathname: "/call", params: { chatId: id, name: title, video: video ? "1" : "0", joining: joining ? "1" : "0" } });
  const running = data?.call ?? null;

  const asking = mentionQuery(draft);
  const suggestions = asking === null || !data ? [] : data.members.filter((each) => !each.me && each.name.toLowerCase().includes(asking.toLowerCase())).slice(0, 5);
  const onDraft = (text: string) => {
    setDraft(text);
    tellTyping(text.trim().length > 0);
  };
  const canSend = !!draft.trim() && !!data && !busy;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen options={{ title }} />
      {data ? (
        <HeaderActions
          actions={[
            ...(member
              ? [
                  { label: "Voice call", icon: "phone" as const, android: "call" as const, onPress: () => call(false, !!running) },
                  { label: "Video call", icon: "video" as const, android: "videocam" as const, onPress: () => call(true, !!running) },
                ]
              : []),
            {
              label: "More",
              icon: "ellipsis.circle" as const,
              menu: [
                { label: "Search", icon: "magnifyingglass" as const, onPress: () => setSearchMode("search") },
                { label: "Starred messages", icon: "star" as const, onPress: () => setSearchMode("starred") },
                { label: "Chat info", icon: "person.2" as const, onPress: () => setMembersOpen(true) },
              ],
            },
          ]}
        />
      ) : null}
      <View className="flex-1 bg-background">
        {running ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Join the call" onPress={() => call(running.video, true)} className="min-h-[52px] flex-row items-center gap-item bg-card px-inset py-stack active:bg-muted">
            <SymbolView {...symbolProps(running.video ? "video.fill" : "phone.fill", { android: running.video ? "videocam" : "call" })} size={20} tintColor={callColors.accept} />
            <Text className="flex-1 text-[15px] leading-[20px]">{running.mine ? "Your call is running" : `${running.startedByName} started a ${running.video ? "video" : "voice"} call`}</Text>
            <Text className="text-[15px] font-semibold text-primary">Join</Text>
          </Pressable>
        ) : null}
        {pinned ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Pinned message: ${pinned.text || pinned.label || ""}`} onPress={() => void reveal(pinned)} className="min-h-[48px] flex-row items-center gap-item bg-card px-inset py-stack active:bg-muted">
            <Icon sf="pin.fill" md="keep" size={18} color={c.primary} />
            <View className="flex-1">
              <Text className="text-[13px] font-bold text-primary">Pinned</Text>
              <Text numberOfLines={1} className="text-[14px] leading-[19px] text-muted-foreground">
                {pinned.text || pinned.label}
              </Text>
            </View>
          </Pressable>
        ) : null}
        {detail.offline && data ? (
          <View className="px-inset pt-stack">
            <SavedCopyNote />
          </View>
        ) : null}
        <View className="flex-1">
          <FlatList
            ref={list}
            inverted={rows.length > 0}
            data={rows}
            keyExtractor={(row) => row.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onEndReached={() => void loadOlder()}
            onEndReachedThreshold={0.4}
            onScroll={(event) => setAway(event.nativeEvent.contentOffset.y > 320)}
            scrollEventThrottle={64}
            onScrollToIndexFailed={(info) => {
              list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
              setTimeout(() => list.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 160);
            }}
            contentContainerStyle={{ paddingVertical: 12, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
            ListFooterComponent={loadingOlder ? <ActivityIndicator style={{ paddingVertical: 12 }} /> : undefined}
            ListEmptyComponent={
              detail.loading ? (
                <View className="px-inset">
                  <ListSkeleton rows={5} />
                </View>
              ) : detail.failed ? (
                <LoadProblem what="This chat" onRetry={() => void refresh()} />
              ) : (
                <EmptyState systemImage="bubble.left.and.bubble.right" title="No messages yet" description={member ? "Write the first message below. Everyone in this chat sees it at once." : "Nobody has written in this chat yet."} />
              )
            }
            renderItem={({ item }) =>
              item.kind === "day" ? (
                <View className="items-center py-item">
                  <Text className="rounded-full bg-muted px-item py-inline text-[13px] font-medium text-muted-foreground">{item.label}</Text>
                </View>
              ) : (
                <Bubble row={item} group={group} others={others} lit={lit === item.id} actions={actions} />
              )
            }
          />
          {away ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to the latest message"
              onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })}
              className="absolute bottom-[12px] right-[16px] h-[44px] w-[44px] items-center justify-center rounded-full border-hairline border-border bg-card active:opacity-80"
            >
              <Icon sf="chevron.down" md="expand_more" size={20} />
            </Pressable>
          ) : null}
        </View>
        {typing.length ? <Text className="px-inset pb-inline text-[13px] italic leading-[18px] text-muted-foreground">{typingLine(typing)}</Text> : null}
        {member ? (
          <View className="bg-background px-item pt-stack" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
            {suggestions.length ? (
              <View className="mb-stack overflow-hidden rounded-[12px] bg-card">
                {suggestions.map((each) => (
                  <Pressable
                    key={each.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Mention ${each.name}`}
                    onPress={() => {
                      mentions.current = [...mentions.current.filter((kept) => kept.id !== each.id), { id: each.id, name: each.name }];
                      setDraft((text) => completeMention(text, each.name));
                    }}
                    className="min-h-[48px] flex-row items-center gap-stack px-item active:bg-muted"
                  >
                    <ChatAvatar name={each.name} imageUrl={each.avatarUrl} size={32} />
                    <Text className="flex-1 text-[16px] leading-[22px]">{each.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {replyTo || editing ? (
              <View className="mb-stack flex-row items-center gap-stack rounded-[12px] border-l-[3px] border-primary bg-card py-inline pl-item">
                <View className="flex-1">
                  <Text className="text-[13px] font-bold text-primary">{editing ? "Editing your message" : `Replying to ${replyTo?.mine ? "yourself" : replyTo?.senderName}`}</Text>
                  <Text numberOfLines={1} className="text-[14px] text-muted-foreground">
                    {editing ? editing.text : replyTo?.text || replyTo?.label}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={editing ? "Stop editing" : "Cancel reply"}
                  onPress={() => {
                    if (editing) setDraft("");
                    setEditing(null);
                    setReplyTo(null);
                  }}
                  className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
                >
                  <Icon sf="xmark" md="close" size={18} muted />
                </Pressable>
              </View>
            ) : null}
            {recording && Voice ? (
              <Voice.RecorderBar
                onCancel={() => setRecording(false)}
                onProblem={(message) => toast.show({ message })}
                onDone={(out) => {
                  setRecording(false);
                  sendFile(out, "Voice note");
                }}
              />
            ) : (
              <View className="flex-row items-end gap-stack">
                {!editing ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Add a picture, file, poll, location or event" disabled={!data || busy} onPress={() => setAttachOpen(true)} className="h-[44px] w-[44px] items-center justify-center rounded-full active:bg-muted">
                    {busy ? <ActivityIndicator /> : <Icon sf="plus" md="add" size={24} color={c.primary} />}
                  </Pressable>
                ) : null}
                <TextInput
                  accessibilityLabel="Message"
                  value={draft}
                  onChangeText={onDraft}
                  onBlur={() => tellTyping(false)}
                  placeholder="Message"
                  placeholderTextColor={c.mutedForeground}
                  multiline
                  maxLength={4000}
                  className="max-h-[132px] min-h-[44px] flex-1 rounded-[22px] bg-input px-inset py-[10px] text-[16px] leading-[22px] text-foreground"
                />
                {canSend || editing || !Voice ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={editing ? "Save the change" : "Send"} accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={send} className={cn("h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80", canSend ? "" : "opacity-40")}>
                    <SymbolView {...symbolProps(editing ? "checkmark" : "arrow.up", { android: editing ? "check" : "arrow_upward" })} size={22} tintColor={c.primaryForeground} />
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Record a voice note"
                    disabled={!data}
                    onPress={() => {
                      tick();
                      setRecording(true);
                    }}
                    className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80"
                  >
                    <SymbolView {...symbolProps("mic.fill", { android: "mic" })} size={22} tintColor={c.primaryForeground} />
                  </Pressable>
                )}
              </View>
            )}
          </View>
        ) : data ? (
          <View className="px-inset pt-item" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
            <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">Only members of this chat can write or call in it.</Text>
          </View>
        ) : null}
      </View>

      <ActionsSheet msg={picked} admin={admin} canCopy={copyAvailable} onClose={() => setPicked(null)} onReact={(emoji) => (picked ? (react(picked, emoji), setPicked(null)) : undefined)} onAction={act} />
      <Sheet visible={!!reporting} onClose={() => setReporting(null)} title="Why are you reporting this message?">
        {REASONS.map((reason) => (
          <SheetRow key={reason} sf="flag" md="flag" label={reason} onPress={() => (reporting ? void report(reporting, reason) : undefined)} />
        ))}
      </Sheet>
      <AttachSheet visible={attachOpen} onClose={() => setAttachOpen(false)} onPick={(what) => void attach(what)} />
      <PollSheet
        visible={pollOpen}
        onClose={() => setPollOpen(false)}
        onSend={(poll) => {
          setPollOpen(false);
          queue({ text: "", poll }, { kind: "poll", label: "Poll", text: poll.question, poll: { question: poll.question, multiple: poll.multiple, voters: 0, options: poll.options.map((text) => ({ text, votes: 0, mine: false, faces: [] })) } });
        }}
      />
      <EventSheet
        visible={eventOpen}
        onClose={() => setEventOpen(false)}
        onSend={(event) => {
          setEventOpen(false);
          queue({ text: "", event }, { kind: "event", label: "Event", text: event.name, event: { name: event.name, description: event.description ?? null, startsAt: event.startsAt, endsAt: event.endsAt ?? null, location: event.location ?? null, going: 1, maybe: 0, no: 0, mine: "going", cancelled: false, faces: [{ name: "You", avatarUrl: null }] } });
        }}
      />
      <EventSheet
        visible={!!eventEdit}
        initial={held(eventEdit)?.event ?? null}
        onClose={() => setEventEdit(null)}
        onSend={(event) => {
          const msg = held(eventEdit);
          setEventEdit(null);
          if (msg) editEvent(msg, event);
        }}
      />
      <LocationSheet visible={placeOpen} onClose={() => setPlaceOpen(false)} onSend={sendPlace} />
      <PlaceSheet msg={held(mapFor)} onClose={() => setMapFor(null)} onStop={stopLive} />
      <VotesSheet msg={held(votesFor)} onClose={() => setVotesFor(null)} />
      <EventDetailSheet
        msg={held(eventFor)}
        onClose={() => setEventFor(null)}
        onAnswer={answer}
        onEdit={(msg) => {
          setEventFor(null);
          setEventEdit(msg.id);
        }}
        onCancel={cancelEvent}
      />
      <ForwardSheet msg={forwarding} chats={chats.chats} onClose={() => setForwarding(null)} onPick={forward} />
      <InfoSheet msg={infoFor} onClose={() => setInfoFor(null)} />
      <MembersSheet visible={membersOpen} onClose={() => setMembersOpen(false)} detail={data} onBlock={(person, on) => void block(person.id, person.name, on)} />
      <SearchSheet
        mode={searchMode}
        chatId={id}
        onClose={() => setSearchMode(null)}
        onOpen={(msg) => {
          setSearchMode(null);
          void reveal(msg);
        }}
      />
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View className="flex-1 bg-black">
          {viewing ? <Image source={{ uri: viewing }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel="Picture" /> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Close the picture" onPress={() => setViewing(null)} className="absolute right-[12px] h-[44px] w-[44px] items-center justify-center rounded-full bg-white/20 active:opacity-70" style={{ top: insets.top + 8 }}>
            <Icon sf="xmark" md="close" size={20} color="#ffffff" />
          </Pressable>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
