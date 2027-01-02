// What a location, poll or event message opens: the map behind a shared place, the sheet that sends one, who voted
// in a poll, and an event's details with its guests.
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { ChatAvatar } from "@/components/chat-avatar";
import { Field, Icon, Sheet } from "@/components/chat/sheets";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getChatAnswers, type GetChatAnswersOutput } from "@/lib/api.gen";
import { ago, calendarLink, type ChatFace, type ChatMsg, dayLabel, eventRange, LIVE_CHOICES, liveLine, mapTiles, type Rsvp, stillLive, timeLabel } from "@/lib/chat-core";
import { capturePosition, type Position } from "@/lib/location";
import { openLink } from "@/lib/open-link";
import { symbolProps } from "@/lib/symbols";
import { mapColors, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

// The map's tiles ask to be told which app is reading them.
const TILE_HEADERS = { "User-Agent": "Amehnities/1.0 (+https://www.amehnities.org)" };

/** The time now, read again every so often while `on`, so "live" and "updated … ago" stay true. */
export function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

/** A still map with the position at its centre and a pin on it; a live one is green with a ring. */
export function MapView({ lat, lng, width, height, zoom = 15, live = false, radius = 12 }: { lat: number; lng: number; width: number; height: number; zoom?: number; live?: boolean; radius?: number }) {
  const tiles = mapTiles(lat, lng, zoom, width, height);
  return (
    <View accessible={false} style={{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: mapColors.land }}>
      {tiles.map((tile) => (
        <Image key={tile.url} source={Platform.OS === "web" ? { uri: tile.url } : { uri: tile.url, headers: TILE_HEADERS }} style={{ position: "absolute", left: tile.left, top: tile.top, width: 256, height: 256 }} contentFit="fill" cachePolicy="disk" accessibilityIgnoresInvertColors />
      ))}
      {live ? <View style={{ position: "absolute", left: width / 2 - 26, top: height / 2 - 26, width: 52, height: 52, borderRadius: 26, backgroundColor: mapColors.liveRing }} /> : null}
      <View style={{ position: "absolute", left: width / 2 - 17, top: height / 2 - 32, width: 34, height: 34, alignItems: "center", justifyContent: "center" }}>
        <View style={{ position: "absolute", top: 8, width: 12, height: 12, borderRadius: 6, backgroundColor: mapColors.pinDot }} />
        <SymbolView {...symbolProps("mappin.circle.fill", { android: "location_on" })} size={34} tintColor={live ? mapColors.live : mapColors.pin} />
      </View>
      <View style={{ position: "absolute", right: 0, bottom: 0, backgroundColor: mapColors.note, paddingHorizontal: 4 }}>
        <Text className="text-[9px] leading-[13px]" style={{ color: mapColors.noteInk }}>
          © OpenStreetMap
        </Text>
      </View>
    </View>
  );
}

/** Up to three overlapping faces. */
export function Faces({ people, size = 20 }: { people: ChatFace[] | undefined; size?: number }) {
  if (!people?.length) return null;
  return (
    <View className="flex-row items-center">
      {people.slice(0, 3).map((person, at) => (
        <View key={`${person.name}-${at}`} style={at > 0 ? { marginLeft: -6 } : undefined}>
          <ChatAvatar name={person.name} imageUrl={person.avatarUrl} size={size} />
        </View>
      ))}
    </View>
  );
}

export interface NewPlace {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
  liveMinutes?: number;
}

/** Sends where the person is: once, or live for a while, as WhatsApp offers it. */
export function LocationSheet({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (place: NewPlace) => void }) {
  const c = useThemeColors();
  const { width } = useWindowDimensions();
  const [position, setPosition] = useState<Position | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [label, setLabel] = useState("");
  const [liveOpen, setLiveOpen] = useState(false);
  const [minutes, setMinutes] = useState<number>(60);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let gone = false;
    setFinding(true);
    setProblem(null);
    void capturePosition().then((found) => {
      if (gone) return;
      setFinding(false);
      if ("problem" in found) setProblem(found.problem);
      else setPosition(found.position);
    });
    return () => {
      gone = true;
    };
  }, [visible, round]);
  useEffect(() => {
    if (visible) return;
    setPosition(null);
    setLabel("");
    setLiveOpen(false);
    setMinutes(60);
  }, [visible]);

  const send = (live: boolean) => {
    if (!position) return;
    onSend({ lat: position.lat, lng: position.lng, ...(position.accuracy === null ? {} : { accuracy: position.accuracy }), ...(label.trim() ? { label: label.trim() } : {}), ...(live ? { liveMinutes: minutes } : {}) });
  };
  const mapWidth = Math.min(width, 640) - 32;
  const chosen = LIVE_CHOICES.find((choice) => choice.minutes === minutes)?.label ?? "1 hour";

  return (
    <Sheet visible={visible} onClose={onClose} title="Send location">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        {position ? (
          <View>
            <MapView lat={position.lat} lng={position.lng} width={mapWidth} height={170} zoom={16} />
            <Pressable accessibilityRole="button" accessibilityLabel="Find my position again" disabled={finding} onPress={() => setRound((was) => was + 1)} className="absolute right-[8px] top-[8px] h-[44px] w-[44px] items-center justify-center rounded-full bg-background active:opacity-70">
              {finding ? <ActivityIndicator color={c.primary} /> : <Icon sf="location.fill" md="my_location" size={20} color={c.primary} />}
            </Pressable>
          </View>
        ) : (
          <View className="min-h-[170px] items-center justify-center gap-stack rounded-[12px] bg-muted px-item py-item">
            {problem ? (
              <>
                <Text accessibilityRole="alert" className="text-center text-[15px] leading-[20px] text-muted-foreground">
                  {problem}
                </Text>
                <Button variant="tinted" onPress={() => setRound((was) => was + 1)}>
                  Try again
                </Button>
              </>
            ) : (
              <>
                <ActivityIndicator color={c.primary} />
                <Text className="text-[15px] leading-[20px] text-muted-foreground">Finding where you are…</Text>
              </>
            )}
          </View>
        )}
        <Field label="Name this place (optional)" value={label} onChangeText={setLabel} placeholder="Clinic entrance" />

        <View className="overflow-hidden rounded-[14px] bg-card">
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: liveOpen, disabled: !position }} disabled={!position} onPress={() => setLiveOpen((was) => !was)} className={cn("min-h-[64px] flex-row items-center gap-item px-item py-stack active:bg-muted", position ? "" : "opacity-50")}>
            <View className="h-[44px] w-[44px] items-center justify-center rounded-full" style={{ backgroundColor: mapColors.live }}>
              <Icon sf="dot.radiowaves.left.and.right" md="sensors" size={22} color={mapColors.pinDot} />
            </View>
            <View className="flex-1">
              <Text className="text-[16px] font-semibold leading-[22px]">Share live location</Text>
              <Text className="text-[13px] leading-[18px] text-muted-foreground">Updates as you move, while the app stays open</Text>
            </View>
          </Pressable>
          {liveOpen ? (
            <View className="gap-stack px-item pb-item">
              <View accessibilityRole="radiogroup" accessibilityLabel="How long to share" className="flex-row gap-stack">
                {LIVE_CHOICES.map((choice) => {
                  const on = minutes === choice.minutes;
                  return (
                    <Pressable key={choice.minutes} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setMinutes(choice.minutes)} className={cn("min-h-[44px] flex-1 items-center justify-center rounded-full px-stack active:opacity-70", on ? "bg-primary" : "bg-muted")}>
                      <Text className={cn("text-center text-[14px] font-semibold", on ? "text-primary-foreground" : "")}>{choice.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text className="text-[13px] leading-[18px] text-muted-foreground">
                Everyone in this chat sees where you are until {timeLabel(new Date(Date.now() + minutes * 60_000).toISOString())}. You can stop sharing at any time.
              </Text>
              <Button onPress={() => send(true)}>{`Share for ${chosen}`}</Button>
            </View>
          ) : null}
          <View className="bg-border" style={{ height: StyleSheet.hairlineWidth }} />
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !position }} disabled={!position} onPress={() => send(false)} className={cn("min-h-[64px] flex-row items-center gap-item px-item py-stack active:bg-muted", position ? "" : "opacity-50")}>
            <View className="h-[44px] w-[44px] items-center justify-center rounded-full" style={{ backgroundColor: mapColors.pin }}>
              <Icon sf="mappin" md="location_on" size={22} color={mapColors.pinDot} />
            </View>
            <View className="flex-1">
              <Text className="text-[16px] font-semibold leading-[22px]">Send your current location</Text>
              <Text className="text-[13px] leading-[18px] text-muted-foreground">{position ? (position.accuracy === null ? "Ready to send" : `Accurate to ${Math.round(position.accuracy)} m`) : "Waiting for your position"}</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </Sheet>
  );
}

const directions = (lat: number, lng: number) => (Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${lat},${lng}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);

/** The map behind a shared place, with the way there; the sender of a live one can stop it here. */
export function PlaceSheet({ msg, onClose, onStop }: { msg: ChatMsg | null; onClose: () => void; onStop: (msg: ChatMsg) => void }) {
  const { width } = useWindowDimensions();
  const place = msg?.place ?? null;
  const now = useNow(!!place?.liveUntil);
  const live = stillLive(place, now);
  const line = place ? liveLine(place, now) : null;
  const title = place?.label ?? place?.address ?? (msg?.mine ? (place?.liveUntil ? "Your live location" : "Your location") : `${msg?.senderName ?? "Member"}'s ${place?.liveUntil ? "live location" : "location"}`);
  return (
    <Sheet visible={!!msg && !!place} onClose={onClose} title={title}>
      {msg && place ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
          <MapView lat={place.lat} lng={place.lng} width={Math.min(width, 640) - 32} height={280} zoom={16} live={live} />
          {line ? (
            <Text className="text-[15px] font-semibold leading-[20px]" style={live ? { color: mapColors.live } : undefined}>
              {line}
              {live && place.updatedAt ? ` · updated ${ago(place.updatedAt, now)}` : ""}
            </Text>
          ) : null}
          <Text selectable className="text-[14px] leading-[19px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {place.lat.toFixed(6)}, {place.lng.toFixed(6)}
            {place.accuracy != null ? ` · accurate to ${Math.round(place.accuracy)} m` : ""}
          </Text>
          <Button onPress={() => openLink(directions(place.lat, place.lng))}>Get directions</Button>
          {live && msg.mine ? (
            <Pressable accessibilityRole="button" onPress={() => onStop(msg)} className="min-h-[44px] items-center justify-center rounded-control active:bg-muted">
              <Text className="text-[16px] font-semibold text-destructive">Stop sharing</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

type Answers = GetChatAnswersOutput;
type Guest = NonNullable<Answers["event"]>["going"][number];

function useAnswers(id: string | undefined, stamp: string): { answers: Answers | null; failed: boolean } {
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!id) return void setAnswers(null);
    let gone = false;
    getChatAnswers({ messageId: id }).then(
      (answer) => (gone ? undefined : setAnswers(answer)),
      () => (gone ? undefined : setFailed(true)),
    );
    return () => {
      gone = true;
    };
    // Read again whenever the counts on the message change.
  }, [id, stamp]);
  return { answers, failed };
}

function PersonRow({ person, now }: { person: Guest; now: Date }) {
  return (
    <View className="min-h-[44px] flex-row items-center gap-item">
      <ChatAvatar name={person.name} imageUrl={person.avatarUrl} size={32} />
      <Text className="flex-1 text-[16px] leading-[22px]">{person.name}</Text>
      <Text className="text-[13px] text-muted-foreground">
        {dayLabel(person.at, now)}, {timeLabel(person.at)}
      </Text>
    </View>
  );
}

/** Who chose each option of a poll. */
export function VotesSheet({ msg, onClose }: { msg: ChatMsg | null; onClose: () => void }) {
  const c = useThemeColors();
  const poll = msg?.poll ?? null;
  const { answers, failed } = useAnswers(poll ? msg?.id : undefined, (poll?.options ?? []).map((each) => each.votes).join(","));
  const top = Math.max(0, ...(poll?.options ?? []).map((each) => each.votes));
  const now = new Date();
  return (
    <Sheet visible={!!msg && !!poll} onClose={onClose} title={poll?.question ?? "Poll"} full>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <Text className="text-[14px] leading-[19px] text-muted-foreground">{poll?.voters === 1 ? "1 person voted" : `${poll?.voters ?? 0} people voted`}</Text>
        {failed ? <Text className="text-[15px] leading-[20px] text-muted-foreground">The votes could not be loaded. Check your connection and open this again.</Text> : null}
        {(poll?.options ?? []).map((option, at) => {
          const people = answers?.poll?.[at]?.people;
          return (
            <View key={`${at}-${option.text}`} className="gap-stack rounded-[14px] bg-card px-item py-item">
              <View className="flex-row items-start gap-stack">
                <Text className="flex-1 text-[16px] font-bold leading-[22px]">{option.text}</Text>
                <Text className="text-[14px] leading-[22px] text-muted-foreground">{option.votes === 1 ? "1 vote" : `${option.votes} votes`}</Text>
                {top > 0 && option.votes === top ? <SymbolView {...symbolProps("star.fill", { android: "star" })} size={16} tintColor={c.primary} accessibilityLabel="Most votes" /> : null}
              </View>
              {option.votes === 0 ? (
                <Text className="text-[14px] leading-[19px] text-muted-foreground">No votes yet</Text>
              ) : people ? (
                people.map((person, index) => <PersonRow key={`${person.name}-${index}`} person={person} now={now} />)
              ) : failed ? null : (
                <ActivityIndicator style={{ alignSelf: "flex-start" }} />
              )}
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const REPLIES: { value: Rsvp; label: string }[] = [
  { value: "going", label: "Going" },
  { value: "maybe", label: "Maybe" },
  { value: "no", label: "Can't go" },
];

/** An event's details: when, where, the person's reply, the calendar, the guests, and for its maker edit and cancel. */
export function EventDetailSheet({ msg, onClose, onAnswer, onEdit, onCancel }: { msg: ChatMsg | null; onClose: () => void; onAnswer: (msg: ChatMsg, status: Rsvp | null) => void; onEdit: (msg: ChatMsg) => void; onCancel: (msg: ChatMsg) => void }) {
  const event = msg?.event ?? null;
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [msg?.id]);
  const { answers, failed } = useAnswers(event ? msg?.id : undefined, event ? `${event.going},${event.maybe},${event.no},${event.mine}` : "");
  const now = new Date();
  const cancelled = event?.cancelled === true;
  return (
    <Sheet visible={!!msg && !!event} onClose={onClose} title={event?.name ?? "Event"} full>
      {msg && event ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
          {cancelled ? <Text className="text-[15px] font-bold leading-[20px] text-destructive">This event was cancelled.</Text> : null}
          <View className="flex-row items-start gap-stack">
            <Icon sf="clock" md="schedule" size={18} muted />
            <Text className="flex-1 text-[16px] leading-[22px]">{eventRange(event.startsAt, event.endsAt)}</Text>
          </View>
          {event.location ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${event.location} in Maps`} onPress={() => openLink(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location ?? "")}`)} className="min-h-[44px] flex-row items-center gap-stack active:opacity-70">
              <Icon sf="mappin.and.ellipse" md="location_on" size={18} muted />
              <Text className="flex-1 text-[16px] leading-[22px] text-primary">{event.location}</Text>
            </Pressable>
          ) : null}
          {event.description ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{event.description}</Text> : null}

          {!cancelled ? (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel="Your reply" className="flex-row gap-stack">
                {REPLIES.map((choice) => {
                  const on = event.mine === choice.value;
                  return (
                    <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onAnswer(msg, on ? null : choice.value)} className={cn("min-h-[44px] flex-1 items-center justify-center rounded-full px-stack active:opacity-70", on ? "bg-primary" : "bg-primary/15")}>
                      <Text className={cn("text-center text-[15px] font-semibold", on ? "text-primary-foreground" : "text-primary")}>{choice.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Button variant="tinted" onPress={() => openLink(calendarLink(event))}>
                Add to calendar
              </Button>
            </>
          ) : null}
          {msg.mine && !cancelled ? (
            confirming ? (
              <View className="gap-stack rounded-[14px] bg-card px-item py-item">
                <Text className="text-[15px] leading-[20px]">Cancel this event for everyone? It stays in the chat marked as cancelled.</Text>
                <View className="flex-row gap-stack">
                  <Pressable accessibilityRole="button" onPress={() => (setConfirming(false), onCancel(msg))} className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-stack active:opacity-80">
                    <Text className="text-center text-[15px] font-semibold text-destructive-foreground">Yes, cancel it</Text>
                  </Pressable>
                  <Button variant="tinted" className="flex-1" onPress={() => setConfirming(false)}>
                    Keep it
                  </Button>
                </View>
              </View>
            ) : (
              <View className="flex-row gap-stack">
                <Button variant="tinted" className="flex-1" onPress={() => onEdit(msg)}>
                  Edit event
                </Button>
                <Pressable accessibilityRole="button" onPress={() => setConfirming(true)} className="min-h-[44px] flex-1 items-center justify-center rounded-control px-stack active:bg-muted">
                  <Text className="text-center text-[15px] font-semibold text-destructive">Cancel event</Text>
                </Pressable>
              </View>
            )
          ) : null}

          {failed ? <Text className="text-[15px] leading-[20px] text-muted-foreground">The replies could not be loaded. Check your connection and open this again.</Text> : null}
          {REPLIES.map((choice) => {
            const people = answers?.event?.[choice.value];
            const count = event[choice.value];
            return (
              <View key={choice.value} className="gap-inline">
                <Text className="text-[13px] font-bold uppercase text-muted-foreground">
                  {choice.label} · {count}
                </Text>
                {count === 0 ? <Text className="text-[14px] leading-[19px] text-muted-foreground">No one yet</Text> : people ? people.map((person, index) => <PersonRow key={`${person.name}-${index}`} person={person} now={now} />) : failed ? null : <ActivityIndicator style={{ alignSelf: "flex-start" }} />}
              </View>
            );
          })}
        </ScrollView>
      ) : null}
    </Sheet>
  );
}
