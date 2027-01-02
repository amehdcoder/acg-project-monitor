// The sheets a conversation opens: what to do with a message, what to attach, a new poll or event, where to
// forward, who read a message, who is in the chat, and search.
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatAvatar } from "@/components/chat-avatar";
import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getChatMessageInfo, type GetChatMessageInfoOutput, type GetChatOutput, searchChat } from "@/lib/api.gen";
import type { Chat } from "@/lib/chat";
import { type ChatMsg, dayLabel, pollOptions, pollRows, timeLabel } from "@/lib/chat-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const QUICK_REACTIONS = ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}"];

/** A sheet that rises from the bottom edge and closes on a tap outside it. */
export function Sheet({ visible, onClose, title, children, full = false }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; full?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityLabel="Close" onPress={onClose} className="flex-1 justify-end bg-black/40">
          <Pressable onPress={() => undefined} className="overflow-hidden rounded-t-[20px] bg-background pt-stack" style={[{ paddingBottom: Math.max(insets.bottom, 12), maxHeight: "92%" }, full ? { height: "92%" } : null]}>
            <View className="items-center pb-stack">
              <View className="h-[4px] w-[36px] rounded-full bg-foreground/20" />
            </View>
            {title ? (
              <View className="flex-row items-center px-inset pb-stack">
                <Text accessibilityRole="header" className="flex-1 text-[17px] font-bold leading-[22px]">
                  {title}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-muted">
                  <Icon sf="xmark" md="close" size={18} muted />
                </Pressable>
              </View>
            ) : null}
            {children}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Icon({ sf, md, size = 22, danger = false, muted = false, color }: { sf: SFSymbol; md: AndroidSymbol; size?: number; danger?: boolean; muted?: boolean; color?: string }) {
  const c = useThemeColors();
  return <SymbolView {...symbolProps(sf, { android: md })} size={size} tintColor={color ?? (danger ? c.destructive : muted ? c.mutedForeground : c.foreground)} />;
}

export function SheetRow({ sf, md, label, detail, danger = false, onPress }: { sf: SFSymbol; md: AndroidSymbol; label: string; detail?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[52px] flex-row items-center gap-item px-inset py-stack active:bg-muted">
      <Icon sf={sf} md={md} danger={danger} />
      <View className="flex-1">
        <Text className={cn("text-[17px] leading-[22px]", danger ? "text-destructive" : "")}>{label}</Text>
        {detail ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

export type MessageAction = "reply" | "copy" | "forward" | "star" | "edit" | "pin" | "info" | "delete" | "report" | "block";

/** What can be done with one message, with the quick reactions across the top. */
export function ActionsSheet({ msg, admin, canCopy, onClose, onReact, onAction }: { msg: ChatMsg | null; admin: boolean; canCopy: boolean; onClose: () => void; onReact: (emoji: string | null) => void; onAction: (action: MessageAction) => void }) {
  const mine = msg?.mine ?? false;
  const own = msg?.reactions?.find((each) => each.mine)?.emoji ?? null;
  return (
    <Sheet visible={!!msg} onClose={onClose}>
      {msg ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <View className="flex-row justify-between px-inset pb-stack">
            {QUICK_REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityState={{ selected: own === emoji }}
                accessibilityLabel={own === emoji ? `Take off ${emoji}` : `React with ${emoji}`}
                onPress={() => onReact(own === emoji ? null : emoji)}
                className={cn("h-[48px] w-[48px] items-center justify-center rounded-full active:bg-muted", own === emoji ? "bg-primary/15" : "")}
              >
                <Text className="text-[28px] leading-[34px]">{emoji}</Text>
              </Pressable>
            ))}
          </View>
          <SheetRow sf="arrowshape.turn.up.left" md="reply" label="Reply" onPress={() => onAction("reply")} />
          {canCopy && msg.text ? <SheetRow sf="doc.on.doc" md="content_copy" label="Copy" onPress={() => onAction("copy")} /> : null}
          <SheetRow sf="arrowshape.turn.up.right" md="forward" label="Forward" onPress={() => onAction("forward")} />
          <SheetRow sf={msg.starred ? "star.slash" : "star"} md="star" label={msg.starred ? "Remove star" : "Star"} onPress={() => onAction("star")} />
          {mine && (msg.kind ?? "text") === "text" && msg.text ? <SheetRow sf="pencil" md="edit" label="Edit" onPress={() => onAction("edit")} /> : null}
          {admin ? <SheetRow sf={msg.pinned ? "pin.slash" : "pin"} md="keep" label={msg.pinned ? "Unpin" : "Pin for everyone"} onPress={() => onAction("pin")} /> : null}
          {mine ? <SheetRow sf="info.circle" md="info" label="Message info" detail="Who has read it and who reacted" onPress={() => onAction("info")} /> : null}
          {mine || admin ? <SheetRow sf="trash" md="delete" label="Delete for everyone" danger onPress={() => onAction("delete")} /> : null}
          {!mine ? (
            <>
              <SheetRow sf="flag" md="flag" label="Report message" danger onPress={() => onAction("report")} />
              <SheetRow sf="hand.raised" md="block" label={`Block ${msg.senderName}`} danger onPress={() => onAction("block")} />
            </>
          ) : null}
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

export type Attach = "camera" | "library" | "video" | "file" | "poll" | "place" | "event";

export function AttachSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (what: Attach) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Add to this chat">
      <ScrollView>
        <SheetRow sf="camera" md="photo_camera" label="Camera" detail="Take a picture now" onPress={() => onPick("camera")} />
        <SheetRow sf="photo.on.rectangle" md="photo_library" label="Photo" detail="Choose a picture on this phone" onPress={() => onPick("library")} />
        <SheetRow sf="video" md="videocam" label="Video" detail="Choose a video on this phone" onPress={() => onPick("video")} />
        <SheetRow sf="doc" md="description" label="Document" detail="A PDF or any other file" onPress={() => onPick("file")} />
        <SheetRow sf="chart.bar" md="bar_chart" label="Poll" detail="Ask the chat a question" onPress={() => onPick("poll")} />
        <SheetRow sf="mappin.and.ellipse" md="location_on" label="Location" detail="Where you are now, or live as you move" onPress={() => onPick("place")} />
        <SheetRow sf="calendar" md="event" label="Event" detail="Invite the chat to something" onPress={() => onPick("event")} />
      </ScrollView>
    </Sheet>
  );
}

export function Field({ label, value, onChangeText, placeholder, multiline = false, autoFocus = false, bare = false }: { label: string; value: string; onChangeText: (text: string) => void; placeholder?: string; multiline?: boolean; autoFocus?: boolean; bare?: boolean }) {
  const c = useThemeColors();
  return (
    <View className="gap-inline">
      {bare ? null : <Text className="text-[13px] font-semibold text-muted-foreground">{label}</Text>}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.mutedForeground}
        multiline={multiline}
        autoFocus={autoFocus}
        className={cn("min-h-[48px] rounded-[12px] bg-input px-item py-[12px] text-[16px] leading-[22px] text-foreground", multiline ? "max-h-[120px]" : "")}
      />
    </View>
  );
}

export interface NewPoll {
  question: string;
  options: string[];
  multiple: boolean;
}

export function PollSheet({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (poll: NewPoll) => void }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(true);
  useEffect(() => {
    if (!visible) return;
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(true);
  }, [visible]);
  const { clean, repeated } = pollOptions(options);
  const ready = question.trim().length > 0 && clean.length >= 2 && !repeated;
  return (
    <Sheet visible={visible} onClose={onClose} title="Create poll">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <Field label="Question" value={question} onChangeText={setQuestion} placeholder="Ask a question" autoFocus />
        <Text className="text-[13px] font-semibold text-muted-foreground">Options</Text>
        {/* A new empty row appears as soon as the last one is written in, as on WhatsApp. */}
        {options.map((option, at) => (
          <View key={at} className="flex-row items-center gap-stack">
            <View className="flex-1">
              <Field label={`Option ${at + 1}`} bare value={option} onChangeText={(text) => setOptions((list) => pollRows(list.map((each, index) => (index === at ? text : each))))} placeholder="Add option" />
            </View>
            {option.trim() && options.length > 2 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove option ${at + 1}`} onPress={() => setOptions((list) => pollRows(list.filter((_, index) => index !== at)))} className="h-[44px] w-[44px] items-center justify-center rounded-full active:bg-muted">
                <Icon sf="xmark" md="close" size={16} muted />
              </Pressable>
            ) : null}
          </View>
        ))}
        {repeated ? (
          <Text accessibilityRole="alert" className="text-[13px] leading-[18px] text-destructive">
            “{repeated}” is written twice. Each option must be different.
          </Text>
        ) : (
          <Text className="text-[13px] leading-[18px] text-muted-foreground">{clean.length >= 12 ? "A poll can have up to 12 options." : "Add at least two options."}</Text>
        )}
        <Toggle label="Allow multiple answers" value={multiple} onChange={setMultiple} />
        <Button disabled={!ready} className={ready ? "" : "opacity-40"} onPress={() => onSend({ question: question.trim(), options: clean, multiple })}>
          Send poll
        </Button>
      </ScrollView>
    </Sheet>
  );
}

export interface NewEvent {
  name: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
}

const onDay = (was: Date, date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), was.getHours(), was.getMinutes());
const atTime = (was: Date, date: Date) => new Date(was.getFullYear(), was.getMonth(), was.getDate(), date.getHours(), date.getMinutes());

/** A new event, or with `initial` the person's own event being changed. */
export function EventSheet({ visible, onClose, onSend, initial }: { visible: boolean; onClose: () => void; onSend: (event: NewEvent) => void; initial?: { name: string; description: string | null; startsAt: string; endsAt: string | null; location: string | null } | null | undefined }) {
  const [name, setName] = useState("");
  const [where, setWhere] = useState("");
  const [about, setAbout] = useState("");
  const [when, setWhen] = useState(() => new Date());
  const [hasEnd, setHasEnd] = useState(false);
  const [until, setUntil] = useState(() => new Date());
  useEffect(() => {
    if (!visible) return;
    const start = initial ? new Date(initial.startsAt) : new Date();
    if (!initial) start.setHours(start.getHours() + 1, 0, 0, 0);
    setName(initial?.name ?? "");
    setWhere(initial?.location ?? "");
    setAbout(initial?.description ?? "");
    setWhen(start);
    setHasEnd(!!initial?.endsAt);
    setUntil(initial?.endsAt ? new Date(initial.endsAt) : new Date(start.getTime() + 3_600_000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const endProblem = hasEnd && until.getTime() <= when.getTime();
  const ready = name.trim().length > 0 && !endProblem;
  return (
    <Sheet visible={visible} onClose={onClose} title={initial ? "Edit event" : "Create event"}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <Field label="Event name" value={name} onChangeText={setName} placeholder="Team review meeting" autoFocus={!initial} />
        <Field label="Description (optional)" value={about} onChangeText={setAbout} multiline />
        <DateField label="Start date" value={when} onChange={(date) => setWhen((was) => onDay(was, date))} />
        <DateField label="Start time" mode="time" value={when} onChange={(date) => setWhen((was) => atTime(was, date))} />
        <Toggle
          label="Add end date and time"
          value={hasEnd}
          onChange={(on) => {
            setHasEnd(on);
            if (on && until.getTime() <= when.getTime()) setUntil(new Date(when.getTime() + 3_600_000));
          }}
        />
        {hasEnd ? (
          <>
            <DateField label="End date" value={until} onChange={(date) => setUntil((was) => onDay(was, date))} />
            <DateField label="End time" mode="time" value={until} onChange={(date) => setUntil((was) => atTime(was, date))} />
            {endProblem ? (
              <Text accessibilityRole="alert" className="text-[13px] leading-[18px] text-destructive">
                The event must end after it starts.
              </Text>
            ) : null}
          </>
        ) : null}
        <Field label="Location (optional)" value={where} onChangeText={setWhere} placeholder="Where is it?" />
        <Button
          disabled={!ready}
          className={ready ? "" : "opacity-40"}
          onPress={() => onSend({ name: name.trim(), startsAt: when.toISOString(), ...(hasEnd ? { endsAt: until.toISOString() } : {}), ...(where.trim() ? { location: where.trim() } : {}), ...(about.trim() ? { description: about.trim() } : {}) })}
        >
          {initial ? "Save changes" : "Send event"}
        </Button>
      </ScrollView>
    </Sheet>
  );
}

/** Where to forward a message: the open project's other chats. */
export function ForwardSheet({ msg, chats, onClose, onPick }: { msg: ChatMsg | null; chats: Chat[]; onClose: () => void; onPick: (chat: Chat) => void }) {
  return (
    <Sheet visible={!!msg} onClose={onClose} title="Forward to">
      <ScrollView>
        {chats.map((chat) => (
          <Pressable key={chat.id} accessibilityRole="button" accessibilityLabel={`Forward to ${chat.name}`} onPress={() => onPick(chat)} className="min-h-[64px] flex-row items-center gap-item px-inset py-stack active:bg-muted">
            <ChatAvatar name={chat.name} imageUrl={chat.iconUrl} size={44} />
            <Text className="flex-1 text-[17px] leading-[22px]">{chat.name}</Text>
            <Icon sf="arrowshape.turn.up.right" md="forward" size={18} muted />
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}

export function InfoSheet({ msg, onClose }: { msg: ChatMsg | null; onClose: () => void }) {
  const [info, setInfo] = useState<GetChatMessageInfoOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const id = msg?.id;
  useEffect(() => {
    setInfo(null);
    setFailed(false);
    if (!id) return;
    let gone = false;
    getChatMessageInfo({ messageId: id }).then(
      (answer) => (gone ? undefined : setInfo(answer)),
      () => (gone ? undefined : setFailed(true)),
    );
    return () => {
      gone = true;
    };
  }, [id]);
  const now = new Date();
  return (
    <Sheet visible={!!msg} onClose={onClose} title="Message info">
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        {failed ? (
          <Text className="text-[15px] leading-[20px] text-muted-foreground">This could not be loaded. Check your connection and open it again.</Text>
        ) : !info ? (
          <ActivityIndicator style={{ paddingVertical: 24 }} />
        ) : (
          <>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              Sent {dayLabel(info.sentAt, now)} at {timeLabel(info.sentAt)}
            </Text>
            <Text className="text-[15px] font-bold">Read by {info.readBy.length}</Text>
            {info.readBy.length ? (
              info.readBy.map((each) => (
                <View key={each.name + each.at} className="flex-row items-center gap-stack">
                  <Icon sf="checkmark.circle.fill" md="done_all" size={18} />
                  <Text className="flex-1 text-[16px] leading-[22px]">{each.name}</Text>
                  <Text className="text-[13px] text-muted-foreground">{timeLabel(each.at)}</Text>
                </View>
              ))
            ) : (
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Nobody has opened the chat since you sent it.</Text>
            )}
            {info.waiting.length ? (
              <>
                <Text className="text-[15px] font-bold">Not read yet by {info.waiting.length}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{info.waiting.join(", ")}</Text>
              </>
            ) : null}
            {info.reactions.length ? (
              <>
                <Text className="text-[15px] font-bold">Reactions</Text>
                {info.reactions.map((each) => (
                  <View key={each.name + each.emoji} className="flex-row items-center gap-stack">
                    <Text className="text-[20px]">{each.emoji}</Text>
                    <Text className="flex-1 text-[16px] leading-[22px]">{each.name}</Text>
                  </View>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

type Member = GetChatOutput["members"][number];

export function MembersSheet({ visible, onClose, detail, onBlock }: { visible: boolean; onClose: () => void; detail: GetChatOutput | null; onBlock: (member: Member, block: boolean) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={detail?.chat.name ?? "Chat"} full>
      <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
        {detail?.chat.description ? <Text className="px-inset pb-item text-[15px] leading-[20px] text-muted-foreground">{detail.chat.description}</Text> : null}
        <Text className="px-inset pb-stack text-[13px] font-semibold text-muted-foreground">{detail?.members.length === 1 ? "1 member" : `${detail?.members.length ?? 0} members`}</Text>
        {(detail?.members ?? []).map((member) => (
          <View key={member.id} className="min-h-[60px] flex-row items-center gap-item px-inset py-stack">
            <ChatAvatar name={member.name} imageUrl={member.avatarUrl} size={40} />
            <View className="flex-1">
              <Text className="text-[16px] leading-[22px]">{member.me ? `${member.name} (you)` : member.name}</Text>
              {member.admin ? <Text className="text-[13px] text-primary">Runs this chat</Text> : null}
              {member.blocked ? <Text className="text-[13px] text-destructive">Blocked: you do not see their messages</Text> : null}
            </View>
            {!member.me ? (
              <Pressable accessibilityRole="button" accessibilityLabel={member.blocked ? `Unblock ${member.name}` : `Block ${member.name}`} onPress={() => onBlock(member, !member.blocked)} className="min-h-[44px] items-center justify-center rounded-full px-item active:bg-muted">
                <Text className={cn("text-[15px] font-semibold", member.blocked ? "text-primary" : "text-destructive")}>{member.blocked ? "Unblock" : "Block"}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

/** Finds messages by their words, or lists the ones the person starred; a tap goes to the message. */
export function SearchSheet({ mode, chatId, onClose, onOpen }: { mode: "search" | "starred" | null; chatId: string; onClose: () => void; onOpen: (msg: ChatMsg) => void }) {
  const c = useThemeColors();
  const [words, setWords] = useState("");
  const [found, setFound] = useState<ChatMsg[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!mode) return;
    setWords("");
    setFound(mode === "starred" ? null : []);
    setFailed(false);
  }, [mode]);
  useEffect(() => {
    if (!mode) return;
    if (mode === "search" && words.trim().length < 2) {
      setFound([]);
      return;
    }
    let gone = false;
    const timer = setTimeout(
      () => {
        searchChat(mode === "starred" ? { chatId, starred: true } : { chatId, words: words.trim() }).then(
          (answer) => (gone ? undefined : (setFound(answer.messages), setFailed(false))),
          () => (gone ? undefined : setFailed(true)),
        );
      },
      mode === "starred" ? 0 : 300,
    );
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [mode, words, chatId]);
  const now = new Date();
  return (
    <Sheet visible={!!mode} onClose={onClose} title={mode === "starred" ? "Starred messages" : "Search this chat"} full>
      {mode === "search" ? (
        <View className="px-inset pb-stack">
          <TextInput
            accessibilityLabel="Search this chat"
            value={words}
            onChangeText={setWords}
            autoFocus
            placeholder="Words in a message"
            placeholderTextColor={c.mutedForeground}
            returnKeyType="search"
            className="min-h-[48px] rounded-[12px] bg-input px-item py-[12px] text-[16px] leading-[22px] text-foreground"
          />
        </View>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
        {failed ? (
          <Text className="px-inset text-[15px] leading-[20px] text-muted-foreground">This could not be loaded. Check your connection and try again.</Text>
        ) : found === null ? (
          <ActivityIndicator style={{ paddingVertical: 24 }} />
        ) : found.length === 0 ? (
          <Text className="px-inset text-[15px] leading-[20px] text-muted-foreground">
            {mode === "starred" ? "Hold a message and choose Star to keep it here." : words.trim().length < 2 ? "Type at least two letters." : "No message in this chat has those words."}
          </Text>
        ) : (
          found.map((msg) => (
            <Pressable key={msg.id} accessibilityRole="button" onPress={() => onOpen(msg)} className="min-h-[60px] flex-row items-center gap-item px-inset py-stack active:bg-muted">
              {msg.imageUrl ? <Image source={{ uri: msg.imageUrl }} style={{ width: 44, height: 44, borderRadius: 8 }} contentFit="cover" /> : null}
              <View className="flex-1">
                <View className="flex-row gap-stack">
                  <Text className="flex-1 text-[14px] font-bold text-primary">{msg.mine ? "You" : msg.senderName}</Text>
                  <Text className="text-[13px] text-muted-foreground">
                    {dayLabel(msg.at, now)}, {timeLabel(msg.at)}
                  </Text>
                </View>
                <Text numberOfLines={3} className="text-[15px] leading-[20px]">
                  {msg.text || msg.label}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </Sheet>
  );
}
