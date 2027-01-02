// One message as it is drawn in a conversation: words, a picture, a voice note, a file, a poll, a place or an event,
// with its reactions beneath and its time and ticks in the corner.
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { Faces, MapView, useNow } from "@/components/chat/extras";
import { ago, type ChatMsg, type ChatPlace, type ChatRow, type Rsvp, eventRange, eventWhen, liveLine, percent, stillLive, ticks, timeLabel, tone } from "@/lib/chat-core";
import { Voice } from "@/lib/chat-voice";
import { symbolProps } from "@/lib/symbols";
import { mapColors, personTones, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface BubbleActions {
  onHold: (msg: ChatMsg) => void;
  onRetry: (msg: ChatMsg) => void;
  onPicture: (msg: ChatMsg) => void;
  onVote: (msg: ChatMsg, option: number, on: boolean) => void;
  onAnswer: (msg: ChatMsg, status: Rsvp | null) => void;
  onReact: (msg: ChatMsg, emoji: string | null) => void;
  /** Opens the map behind a shared place. */
  onPlace: (msg: ChatMsg) => void;
  onStopLive: (msg: ChatMsg) => void;
  /** Opens who voted in a poll. */
  onVotes: (msg: ChatMsg) => void;
  /** Opens an event's details. */
  onEvent: (msg: ChatMsg) => void;
}

const RSVPS: { value: Rsvp; label: string }[] = [
  { value: "going", label: "Going" },
  { value: "maybe", label: "Maybe" },
  { value: "no", label: "Can't go" },
];

const MAP_WIDTH = 244;

/** A shared place as WhatsApp shows it: a map with a pin, its name, and a live line while it is being shared. */
function PlaceCard({ msg, place, ink, soft, actions, hold }: { msg: ChatMsg; place: ChatPlace; ink: string; soft: string; actions: BubbleActions; hold: (() => void) | undefined }) {
  const c = useThemeColors();
  const now = useNow(!!place.liveUntil);
  const live = stillLive(place, now);
  const line = liveLine(place, now);
  const name = place.label ?? place.address;
  return (
    <View style={{ width: MAP_WIDTH }} className="gap-inline pb-inline">
      <Pressable accessibilityRole="button" accessibilityLabel={`Open the map${name ? `: ${name}` : ""}`} onPress={() => actions.onPlace(msg)} onLongPress={hold} className="active:opacity-80">
        <MapView lat={place.lat} lng={place.lng} width={MAP_WIDTH} height={132} live={live} />
      </Pressable>
      {line ? (
        <View className="flex-row items-center gap-inline">
          <SymbolView {...symbolProps("dot.radiowaves.left.and.right", { android: "sensors" })} size={14} tintColor={msg.mine ? c.primaryForeground : live ? mapColors.live : c.mutedForeground} />
          <Text className={cn("flex-1 text-[14px] font-semibold leading-[19px]", msg.mine ? "text-primary-foreground" : live ? "" : "text-muted-foreground")} style={!msg.mine && live ? { color: mapColors.live } : undefined}>
            {line}
          </Text>
        </View>
      ) : null}
      {name || !line ? <Text className={cn("text-[15px] font-semibold leading-[20px]", ink)}>{name ?? "Location"}</Text> : null}
      <Text className={cn("text-[12px] leading-[16px]", soft)} style={{ fontVariant: ["tabular-nums"] }}>
        {live && place.updatedAt ? `Updated ${ago(place.updatedAt, now)}` : place.accuracy != null ? `Accurate to ${Math.round(place.accuracy)} m` : `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`}
      </Text>
      {live && msg.mine && !msg.state ? (
        <Pressable accessibilityRole="button" onPress={() => actions.onStopLive(msg)} className="mt-inline min-h-[44px] items-center justify-center border-t-hairline border-primary-foreground/30 active:opacity-70">
          <Text className="text-[15px] font-semibold text-primary-foreground">Stop sharing</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A notice nobody wrote, such as the summary of a call. */
function Notice({ msg }: { msg: ChatMsg }) {
  return (
    <View className="items-center px-margin pb-stack">
      <View className="max-w-[92%] rounded-[14px] bg-muted px-item py-stack">
        <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">{msg.text}</Text>
      </View>
    </View>
  );
}

export function Bubble({ row, group, others, lit, local, actions }: { row: Extract<ChatRow, { kind: "msg" }>; group: boolean; others: number; lit: boolean; local?: string | null | undefined; actions: BubbleActions }) {
  const c = useThemeColors();
  const { msg } = row;
  if (msg.kind === "system") return <Notice msg={msg} />;
  const failed = msg.state === "failed";
  const ink = msg.mine ? "text-primary-foreground" : "text-foreground";
  const soft = msg.mine ? "text-primary-foreground/80" : "text-muted-foreground";
  const softInk = msg.mine ? c.primaryForeground : c.mutedForeground;
  const state = msg.mine ? ticks(msg, others) : null;
  const file = msg.file;
  const picture = local ?? msg.imageUrl;
  const sound = file?.kind === "audio" && file.url ? file.url : null;
  const plain = !msg.poll && !msg.place && !msg.event;
  const fileOnly = !!file && file.kind !== "image" && !sound;
  const words = plain && msg.text && !(sound && msg.text === "Voice note") && !(fileOnly && msg.text === file?.name) ? msg.text : "";
  const reactions = msg.reactions ?? [];
  const hold = msg.state ? undefined : () => actions.onHold(msg);

  return (
    <View className={cn("px-inset", msg.mine ? "items-end" : "items-start", row.tail ? "pb-stack" : "pb-[2px]", lit ? "bg-primary/10" : "")}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${msg.mine ? "You" : msg.senderName}, ${timeLabel(msg.at)}. ${msg.label ? `${msg.label}. ` : ""}${msg.text}`}
        accessibilityHint={failed ? "Sends the message again" : "Hold for more options"}
        onPress={failed ? () => actions.onRetry(msg) : undefined}
        onLongPress={msg.state ? undefined : () => actions.onHold(msg)}
        delayLongPress={280}
        className={cn("max-w-[86%] rounded-[18px] px-[12px] py-stack active:opacity-80", msg.mine ? "bg-primary" : "bg-card", row.tail ? (msg.mine ? "rounded-br-[6px]" : "rounded-bl-[6px]") : "", failed ? "opacity-70" : "")}
      >
        {row.showName && group ? (
          <Text className="pb-[2px] text-[13px] font-bold" style={{ color: personTones[tone(msg.senderName, personTones.length)] }}>
            {msg.senderName}
          </Text>
        ) : null}
        {msg.forwarded ? (
          <View className="flex-row items-center gap-inline pb-[2px]">
            <SymbolView {...symbolProps("arrowshape.turn.up.right.fill", { android: "forward" })} size={13} tintColor={softInk} />
            <Text className={cn("text-[12px] italic", soft)}>Forwarded</Text>
          </View>
        ) : null}
        {msg.reply ? (
          <View className={cn("mb-inline rounded-[10px] border-l-[3px] px-stack py-inline", msg.mine ? "border-primary-foreground/70 bg-primary-foreground/15" : "border-primary bg-primary/10")}>
            <Text className={cn("text-[13px] font-bold", msg.mine ? "text-primary-foreground" : "text-primary")}>{msg.reply.senderName}</Text>
            <Text numberOfLines={2} className={cn("text-[14px] leading-[19px]", soft)}>
              {msg.reply.text}
            </Text>
          </View>
        ) : null}

        {picture ? (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel="Open the picture" onPress={() => actions.onPicture(msg)} onLongPress={msg.state ? undefined : () => actions.onHold(msg)} className="active:opacity-80">
            <Image source={{ uri: picture }} style={{ width: 236, height: 236, borderRadius: 12, marginBottom: 4 }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
          </Pressable>
        ) : null}

        {sound ? (
          Voice ? (
            <Voice.VoicePlayer url={sound} mine={msg.mine} />
          ) : (
            <Text className={cn("text-[15px] leading-[20px]", soft)}>Voice note. Update the app to play it.</Text>
          )
        ) : null}

        {file && file.kind !== "image" && !sound ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${file.name}`}
            disabled={!file.url}
            onPress={() => (file.url ? void Linking.openURL(file.url).catch(() => undefined) : undefined)}
            className={cn("mb-inline min-h-[52px] flex-row items-center gap-stack rounded-[12px] px-stack py-stack active:opacity-70", msg.mine ? "bg-primary-foreground/15" : "bg-muted")}
          >
            <SymbolView {...symbolProps(file.kind === "video" ? "play.rectangle.fill" : file.kind === "audio" ? "waveform" : "doc.fill", { android: file.kind === "video" ? "smart_display" : file.kind === "audio" ? "graphic_eq" : "description" })} size={26} tintColor={msg.mine ? c.primaryForeground : c.primary} />
            <View className="flex-1">
              <Text className={cn("text-[15px] font-semibold leading-[20px]", ink)}>{file.name}</Text>
              <Text className={cn("text-[12px]", soft)}>{msg.state === "sending" ? "Sending…" : file.url ? (file.kind === "video" ? "Tap to play" : "Tap to open") : "No longer available"}</Text>
            </View>
          </Pressable>
        ) : null}

        {msg.poll ? (
          <View className="min-w-[244px] gap-inline pb-inline">
            <Text className={cn("text-[16px] font-bold leading-[22px]", ink)}>{msg.poll.question}</Text>
            <View className="flex-row items-center gap-inline pb-inline">
              <SymbolView {...symbolProps(msg.poll.multiple ? "checkmark.circle" : "checkmark", { android: msg.poll.multiple ? "done_all" : "check" })} size={13} tintColor={softInk} />
              <Text className={cn("text-[12px]", soft)}>{msg.poll.multiple ? "Select one or more" : "Select one"}</Text>
            </View>
            {msg.poll.options.map((option, at) => {
              // The fullest bar is the option with the most votes, as on WhatsApp.
              const share = percent(option.votes, Math.max(1, ...(msg.poll?.options ?? []).map((each) => each.votes)));
              const box = msg.poll?.multiple;
              return (
                <Pressable
                  key={`${at}-${option.text}`}
                  accessibilityRole={box ? "checkbox" : "radio"}
                  accessibilityState={{ checked: option.mine }}
                  aria-checked={option.mine}
                  accessibilityLabel={`${option.text}, ${option.votes} ${option.votes === 1 ? "vote" : "votes"}`}
                  disabled={!!msg.state}
                  onPress={() => actions.onVote(msg, at, !option.mine)}
                  onLongPress={hold}
                  className="min-h-[48px] justify-center gap-inline active:opacity-70"
                >
                  <View className="flex-row items-center gap-stack">
                    <SymbolView
                      {...symbolProps(option.mine ? (box ? "checkmark.square.fill" : "checkmark.circle.fill") : box ? "square" : "circle", { android: option.mine ? (box ? "check_box" : "check_circle") : box ? "check_box_outline_blank" : "radio_button_unchecked" })}
                      size={22}
                      tintColor={msg.mine ? c.primaryForeground : option.mine ? c.primary : c.mutedForeground}
                    />
                    <Text className={cn("flex-1 text-[15px] leading-[20px]", ink)}>{option.text}</Text>
                    <Faces people={option.faces} size={18} />
                    <Text className={cn("min-w-[12px] text-right text-[14px] font-semibold", ink)} style={{ fontVariant: ["tabular-nums"] }}>
                      {option.votes}
                    </Text>
                  </View>
                  <View className={cn("ml-[30px] h-[6px] overflow-hidden rounded-full", msg.mine ? "bg-primary-foreground/25" : "bg-foreground/10")}>
                    <View className={cn("h-[6px] rounded-full", msg.mine ? "bg-primary-foreground" : "bg-primary")} style={{ width: `${share}%` }} />
                  </View>
                </Pressable>
              );
            })}
            {msg.state ? null : (
              <Pressable accessibilityRole="button" onPress={() => actions.onVotes(msg)} onLongPress={hold} className={cn("mt-inline min-h-[44px] items-center justify-center border-t-hairline active:opacity-70", msg.mine ? "border-primary-foreground/30" : "border-border")}>
                <Text className={cn("text-[15px] font-semibold", msg.mine ? "text-primary-foreground" : "text-primary")}>View votes</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {msg.place ? <PlaceCard msg={msg} place={msg.place} ink={ink} soft={soft} actions={actions} hold={hold} /> : null}

        {msg.event ? (
          <View className="min-w-[244px] gap-stack pb-inline">
            <Pressable accessibilityRole="button" accessibilityLabel={`Event details: ${msg.event.name}`} disabled={!!msg.state} onPress={() => actions.onEvent(msg)} onLongPress={hold} className="min-h-[52px] flex-row items-start gap-stack active:opacity-70">
              <View className={cn("h-[48px] w-[48px] items-center justify-center rounded-[12px]", msg.mine ? "bg-primary-foreground/15" : "bg-muted")}>
                <Text className={cn("text-[10px] font-bold uppercase leading-[12px]", msg.mine ? "text-primary-foreground" : "text-primary")}>{eventWhen(msg.event.startsAt).split(" ")[2]?.replace(",", "") ?? ""}</Text>
                <Text className={cn("text-[18px] font-bold leading-[22px]", ink)}>{eventWhen(msg.event.startsAt).split(" ")[1] ?? ""}</Text>
              </View>
              <View className="flex-1">
                <Text className={cn("text-[16px] font-bold leading-[22px]", ink, msg.event.cancelled ? "line-through opacity-70" : "")}>{msg.event.name}</Text>
                {msg.event.cancelled ? <Text className={cn("text-[12px] font-bold", msg.mine ? "text-primary-foreground" : "text-destructive")}>Cancelled</Text> : null}
                <Text className={cn("text-[13px] leading-[18px]", soft)}>{eventRange(msg.event.startsAt, msg.event.endsAt)}</Text>
                {msg.event.location ? <Text className={cn("text-[13px] leading-[18px]", soft)}>{msg.event.location}</Text> : null}
              </View>
              <SymbolView {...symbolProps("chevron.right", { android: "chevron_right" })} size={14} tintColor={softInk} />
            </Pressable>
            {msg.event.description ? (
              <Text numberOfLines={3} className={cn("text-[15px] leading-[20px]", ink)}>
                {msg.event.description}
              </Text>
            ) : null}
            <View className="min-h-[22px] flex-row items-center gap-inline">
              <Faces people={msg.event.faces} size={18} />
              <Text className={cn("text-[13px]", soft)}>{msg.event.going === 0 ? "No one has replied yet" : `${msg.event.going} going`}</Text>
            </View>
            {msg.event.cancelled ? null : (
              <View className={cn("flex-row gap-inline border-t-hairline pt-stack", msg.mine ? "border-primary-foreground/30" : "border-border")}>
                {RSVPS.map((choice) => {
                  const on = msg.event?.mine === choice.value;
                  return (
                    <Pressable
                      key={choice.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={choice.label}
                      disabled={!!msg.state}
                      onPress={() => actions.onAnswer(msg, on ? null : choice.value)}
                      onLongPress={hold}
                      className={cn("min-h-[44px] flex-1 items-center justify-center rounded-full px-inline active:opacity-70", on ? (msg.mine ? "bg-primary-foreground" : "bg-primary") : msg.mine ? "bg-primary-foreground/15" : "bg-muted")}
                    >
                      <Text className={cn("text-center text-[13px] font-semibold", on ? (msg.mine ? "text-primary" : "text-primary-foreground") : ink)}>{choice.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {words ? <Text className={cn("text-[16px] leading-[22px]", ink)}>{words}</Text> : null}

        <View className="flex-row items-center justify-end gap-inline pt-[2px]">
          {msg.starred ? <SymbolView {...symbolProps("star.fill", { android: "star" })} size={12} tintColor={softInk} /> : null}
          {msg.pinned ? <SymbolView {...symbolProps("pin.fill", { android: "keep" })} size={12} tintColor={softInk} /> : null}
          <Text className={cn("text-[12px]", soft)}>
            {msg.edited ? "Edited · " : ""}
            {msg.state === "sending" ? "Sending…" : timeLabel(msg.at)}
          </Text>
          {state === "sent" || state === "read" ? (
            <SymbolView
              {...symbolProps(state === "read" ? "checkmark.circle.fill" : "checkmark", { android: state === "read" ? "done_all" : "check" })}
              size={14}
              tintColor={softInk}
              accessibilityLabel={state === "read" ? "Read by everyone" : "Sent"}
            />
          ) : null}
        </View>
      </Pressable>

      {reactions.length ? (
        <View className={cn("-mt-[6px] flex-row flex-wrap gap-inline pb-inline", msg.mine ? "justify-end pr-stack" : "pl-stack")}>
          {reactions.map((each) => (
            <Pressable
              key={each.emoji}
              accessibilityRole="button"
              accessibilityLabel={`${each.emoji} ${each.count}. ${each.mine ? "Tap to take yours off" : "Tap to add yours"}`}
              onPress={() => actions.onReact(msg, each.mine ? null : each.emoji)}
              hitSlop={8}
              className={cn("min-h-[28px] flex-row items-center gap-[3px] rounded-full border-hairline px-stack active:opacity-70", each.mine ? "border-primary bg-primary/15" : "border-border bg-card")}
            >
              <Text className="text-[15px]">{each.emoji}</Text>
              {each.count > 1 ? (
                <Text className="text-[12px] font-semibold text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {each.count}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      {failed ? <Text className="pt-inline text-[13px] font-medium text-destructive">Not sent. Tap the message to try again.</Text> : null}
    </View>
  );
}
