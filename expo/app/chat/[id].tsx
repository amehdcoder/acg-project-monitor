import * as Crypto from "expo-crypto";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { blockChatMember, getChat, markChatRead, reportChatMessage, sendChatMessage, unblockChatMember } from "@/lib/api.gen";
import { useChats } from "@/lib/chat";
import { listenToChat } from "@/lib/chat-bell";
import { absorb, chatRows, type ChatMsg, type ChatRow, timeLabel, tone, withPending } from "@/lib/chat-core";
import { tick } from "@/lib/haptics";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { callColors, personTones, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const REASONS = ["Spam or unwanted messages", "Abusive or harmful", "Private information shared", "Something else"];

const union = (a: ChatMsg[], b: ChatMsg[]) => [...new Map([...a, ...b].map((msg) => [msg.id, msg])).values()].sort((x, y) => new Date(x.at).getTime() - new Date(y.at).getTime() || x.id.localeCompare(y.id));

function Bubble({ row, group, onHold, onRetry }: { row: Extract<ChatRow, { kind: "msg" }>; group: boolean; onHold: (msg: ChatMsg) => void; onRetry: (msg: ChatMsg) => void }) {
  const { msg } = row;
  const failed = msg.state === "failed";
  const ink = msg.mine ? "text-primary-foreground" : "text-foreground";
  const soft = msg.mine ? "text-primary-foreground/80" : "text-muted-foreground";
  return (
    <View className={cn("px-inset", msg.mine ? "items-end" : "items-start", row.tail ? "pb-stack" : "pb-[2px]")}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${msg.mine ? "You" : msg.senderName}, ${timeLabel(msg.at)}. ${msg.label ? `${msg.label}. ` : ""}${msg.text}`}
        accessibilityHint={failed ? "Sends the message again" : "Hold for more options"}
        onPress={failed ? () => onRetry(msg) : undefined}
        onLongPress={msg.state ? undefined : () => onHold(msg)}
        delayLongPress={280}
        className={cn("max-w-[84%] rounded-[18px] px-[12px] py-stack active:opacity-80", msg.mine ? "bg-primary" : "bg-card", row.tail ? (msg.mine ? "rounded-br-[6px]" : "rounded-bl-[6px]") : "", failed ? "opacity-70" : "")}
      >
        {row.showName && group ? (
          <Text className="pb-[2px] text-[13px] font-bold" style={{ color: personTones[tone(msg.senderName, personTones.length)] }}>
            {msg.senderName}
          </Text>
        ) : null}
        {msg.reply ? (
          <View className={cn("mb-inline rounded-[10px] border-l-[3px] px-stack py-inline", msg.mine ? "border-primary-foreground/70 bg-primary-foreground/15" : "border-primary bg-primary/10")}>
            <Text className={cn("text-[13px] font-bold", msg.mine ? "text-primary-foreground" : "text-primary")}>{msg.reply.senderName}</Text>
            <Text numberOfLines={2} className={cn("text-[14px] leading-[19px]", soft)}>
              {msg.reply.text}
            </Text>
          </View>
        ) : null}
        {msg.imageUrl ? <Image source={{ uri: msg.imageUrl }} style={{ width: 232, height: 232, borderRadius: 12, marginBottom: 4 }} contentFit="cover" transition={150} accessibilityLabel="Photo" /> : null}
        {msg.label ? <Text className={cn("text-[12px] font-bold uppercase tracking-wide", soft)}>{msg.label}</Text> : null}
        {msg.text ? <Text className={cn("text-[16px] leading-[22px]", ink)}>{msg.text}</Text> : null}
        <Text className={cn("self-end pt-[2px] text-[12px]", soft)}>
          {msg.edited ? "Edited · " : ""}
          {msg.state === "sending" ? "Sending…" : timeLabel(msg.at)}
        </Text>
      </Pressable>
      {failed ? <Text className="pt-inline text-[13px] font-medium text-destructive">Not sent. Tap the message to try again.</Text> : null}
    </View>
  );
}

function SheetRow({ icon, android, label, danger = false, onPress }: { icon: Parameters<typeof symbolProps>[0]; android?: Parameters<typeof symbolProps>[1] extends infer O ? (O extends { android?: infer A } ? A : never) : never; label: string; danger?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[52px] flex-row items-center gap-item px-inset active:bg-muted">
      <SymbolView {...symbolProps(icon, android ? { android } : {})} size={22} tintColor={danger ? c.destructive : c.foreground} />
      <Text className={cn("flex-1 text-[17px] leading-[22px]", danger ? "text-destructive" : "")}>{label}</Text>
    </Pressable>
  );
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
  const [picked, setPicked] = useState<ChatMsg | null>(null);
  const [reporting, setReporting] = useState<ChatMsg | null>(null);
  const replies = useRef(new Map<string, string>());
  const gotFirst = useRef(false);

  const data = detail.data;
  useEffect(() => {
    if (!data) return;
    setStore((held) => absorb(held, data.messages));
    if (!gotFirst.current) {
      gotFirst.current = true;
      setMore(data.more);
    }
  }, [data]);

  // The chat rings when a message or a call changes: read it again then.
  const refresh = detail.refresh;
  useEffect(() => listenToChat(id, () => void refresh()), [id, refresh]);

  // Opening a chat, or a message arriving while it is open, marks it read, as on the web.
  const latestOther = useMemo(() => [...(data?.messages ?? [])].reverse().find((msg) => !msg.mine)?.id ?? null, [data]);
  const refreshList = chats.list.refresh;
  useEffect(() => {
    if (!latestOther) return;
    markChatRead({ chatId: id }).then(() => refreshList(), () => undefined);
  }, [id, latestOther, refreshList]);

  const rows = useMemo(() => chatRows(withPending(store, pending), new Date()), [store, pending]);
  const title = data?.chat.name ?? params.name ?? "Chat";
  const member = data?.chat.member ?? true;
  const people = data?.members.length ?? 0;
  const group = people !== 2;

  const deliver = useCallback(
    async (msg: ChatMsg) => {
      setPending((list) => list.map((each) => (each.id === msg.id ? { ...each, state: "sending" } : each)));
      try {
        const replyToId = replies.current.get(msg.id);
        const saved = await sendChatMessage({ id, messageId: msg.id, text: msg.text, ...(replyToId ? { replyToId } : {}) });
        setStore((held) => union(held, [saved]));
        setPending((list) => list.filter((each) => each.id !== msg.id));
        replies.current.delete(msg.id);
        void refreshList();
      } catch {
        setPending((list) => list.map((each) => (each.id === msg.id ? { ...each, state: "failed" } : each)));
      }
    },
    [id, refreshList],
  );

  const send = () => {
    const text = draft.trim();
    if (!text || !data) return;
    tick();
    const msg: ChatMsg = { id: Crypto.randomUUID(), senderId: data.me.id, senderName: data.me.name, mine: true, text, label: null, imageUrl: null, reply: replyTo ? { senderName: replyTo.senderName, text: replyTo.text || replyTo.label || "" } : null, edited: false, at: new Date().toISOString(), state: "sending" };
    if (replyTo) replies.current.set(msg.id, replyTo.id);
    setPending((list) => [...list, msg]);
    setDraft("");
    setReplyTo(null);
    void deliver(msg);
  };

  const loadOlder = async () => {
    const first = store[0];
    if (!more || loadingOlder || !first) return;
    setLoadingOlder(true);
    try {
      const page = await getChat({ id, before: first.at });
      setStore((held) => union(page.messages, held));
      setMore(page.more);
    } catch {
      // Scrolling up again asks once more.
    } finally {
      setLoadingOlder(false);
    }
  };

  const block = async (msg: ChatMsg) => {
    setPicked(null);
    try {
      await blockChatMember({ userId: msg.senderId });
      setStore((held) => held.filter((each) => each.senderId !== msg.senderId));
      void refreshList();
      toast.show({
        message: `${msg.senderName} blocked`,
        action: { label: "Undo", onPress: () => void unblockChatMember({ userId: msg.senderId }).then(() => Promise.all([refresh(), refreshList()]), () => undefined) },
      });
    } catch {
      toast.show({ message: "Could not block. Check your connection." });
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

  const call = (video: boolean, joining = false) => router.push({ pathname: "/call", params: { chatId: id, name: title, video: video ? "1" : "0", joining: joining ? "1" : "0" } });
  const running = data?.call ?? null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen options={{ title }} />
      {member && data ? (
        <HeaderActions
          actions={[
            { label: "Voice call", icon: "phone", android: "call", onPress: () => call(false, !!running) },
            { label: "Video call", icon: "video", android: "videocam", onPress: () => call(true, !!running) },
          ]}
        />
      ) : null}
      <View className="flex-1 bg-background">
        {running ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Join the call" onPress={() => call(running.video, true)} className="min-h-[52px] flex-row items-center gap-item border-b border-border bg-card px-inset py-stack active:bg-muted">
            <SymbolView {...symbolProps(running.video ? "video.fill" : "phone.fill", { android: running.video ? "videocam" : "call" })} size={20} tintColor={callColors.accept} />
            <Text className="flex-1 text-[15px] leading-[20px]">{running.mine ? "Your call is running" : `${running.startedByName} started a ${running.video ? "video" : "voice"} call`}</Text>
            <Text className="text-[15px] font-semibold text-primary">Join</Text>
          </Pressable>
        ) : null}
        {detail.offline && data ? (
          <View className="px-inset pt-stack">
            <SavedCopyNote />
          </View>
        ) : null}
        <FlatList
          inverted={rows.length > 0}
          data={rows}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onEndReached={() => void loadOlder()}
          onEndReachedThreshold={0.4}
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
              <Bubble row={item} group={group} onHold={setPicked} onRetry={(msg) => void deliver(msg)} />
            )
          }
        />
        {member ? (
          <View className="border-t border-border bg-background px-item pt-stack" style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
            {replyTo ? (
              <View className="mb-stack flex-row items-center gap-stack rounded-[12px] border-l-[3px] border-primary bg-card py-inline pl-item">
                <View className="flex-1">
                  <Text className="text-[13px] font-bold text-primary">Replying to {replyTo.mine ? "yourself" : replyTo.senderName}</Text>
                  <Text numberOfLines={1} className="text-[14px] text-muted-foreground">
                    {replyTo.text || replyTo.label}
                  </Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setReplyTo(null)} className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60">
                  <SymbolView {...symbolProps("xmark", { android: "close" })} size={18} tintColor={c.mutedForeground} />
                </Pressable>
              </View>
            ) : null}
            <View className="flex-row items-end gap-stack">
              <TextInput
                accessibilityLabel="Message"
                value={draft}
                onChangeText={setDraft}
                placeholder="Message"
                placeholderTextColor={c.mutedForeground}
                multiline
                maxLength={4000}
                className="max-h-[132px] min-h-[44px] flex-1 rounded-[22px] bg-input px-inset py-[10px] text-[16px] leading-[22px] text-foreground"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                accessibilityState={{ disabled: !draft.trim() || !data }}
                disabled={!draft.trim() || !data}
                onPress={send}
                className={cn("h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80", !draft.trim() || !data ? "opacity-40" : "")}
              >
                <SymbolView {...symbolProps("arrow.up", { android: "arrow_upward" })} size={22} tintColor={c.primaryForeground} />
              </Pressable>
            </View>
          </View>
        ) : data ? (
          <View className="border-t border-border px-inset pt-item" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
            <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">Only members of this chat can write or call in it.</Text>
          </View>
        ) : null}
      </View>

      <Modal visible={!!picked || !!reporting} transparent animationType="fade" onRequestClose={() => (setPicked(null), setReporting(null))}>
        <Pressable accessibilityLabel="Close" onPress={() => (setPicked(null), setReporting(null))} className="flex-1 justify-end bg-black/40">
          <Pressable onPress={() => undefined} className="overflow-hidden rounded-t-[20px] bg-background pt-stack" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
            {reporting ? (
              <>
                <Text accessibilityRole="header" className="px-inset pb-stack pt-stack text-[17px] font-bold">
                  Why are you reporting this message?
                </Text>
                {REASONS.map((reason) => (
                  <SheetRow key={reason} icon="flag" android="flag" label={reason} onPress={() => void report(reporting, reason)} />
                ))}
              </>
            ) : picked ? (
              <>
                <SheetRow
                  icon="arrowshape.turn.up.left"
                  android="reply"
                  label="Reply"
                  onPress={() => {
                    setReplyTo(picked);
                    setPicked(null);
                  }}
                />
                {!picked.mine ? (
                  <>
                    <SheetRow
                      icon="flag"
                      android="flag"
                      label="Report message"
                      danger
                      onPress={() => {
                        setReporting(picked);
                        setPicked(null);
                      }}
                    />
                    <SheetRow icon="hand.raised" android="block" label={`Block ${picked.senderName}`} danger onPress={() => void block(picked)} />
                  </>
                ) : null}
              </>
            ) : null}
            <SheetRow icon="xmark" android="close" label="Cancel" onPress={() => (setPicked(null), setReporting(null))} />
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}
