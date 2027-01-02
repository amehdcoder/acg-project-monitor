import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CallAudio, CallVideo } from "@/components/call-media";
import { ChatAvatar } from "@/components/chat-avatar";
import { Text } from "@/components/ui/Text";
import { endChatCall, getChatCall, startChatCall } from "@/lib/api.gen";
import { CallEngine, clock, phaseLabel, WAIT_MS, type CallPerson, type CallView, type Signal } from "@/lib/call-core";
import { useChats } from "@/lib/chat";
import { joinCallRoom, listenToChat, type CallRoom } from "@/lib/chat-bell";
import { impact, success } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/motion";
import { callKit, callSound } from "@/lib/rtc";
import { symbolProps } from "@/lib/symbols";
import { callColors } from "@/lib/theme";

const START: CallView = { phase: "starting", muted: false, cameraOff: true, front: true, local: null, localKey: 0, people: [], notice: null, since: null, ended: null };

/** A soft ring that spreads from the picture while the call waits for an answer. */
function Ripple({ delay, size }: { delay: number; size: number }) {
  const still = useReduceMotion();
  const spread = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    spread.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [delay, spread, still]);
  const style = useAnimatedStyle(() => ({ opacity: 0.28 * (1 - spread.value), transform: [{ scale: 1 + spread.value * 0.9 }] }));
  if (still) return null;
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: callColors.ink }, style]} />;
}

function Control({ icon, android, label, on = false, danger = false, onPress }: { icon: SFSymbol; android: AndroidSymbol; label: string; on?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <View className="min-w-[56px] items-center gap-stack">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={() => {
          impact();
          onPress();
        }}
        className="h-[56px] w-[56px] items-center justify-center rounded-full active:opacity-75"
        style={{ backgroundColor: danger ? callColors.end : on ? callColors.active : callColors.panel }}
      >
        <SymbolView {...symbolProps(icon, { android })} size={26} tintColor={on && !danger ? callColors.activeInk : callColors.ink} />
      </Pressable>
      <Text className="text-center text-[12px] leading-[16px]" style={{ color: callColors.dim }}>
        {label}
      </Text>
    </View>
  );
}

function Tile({ person, big }: { person: CallPerson; big: boolean }) {
  const showing = !!person.stream && !person.cameraOff && person.stream.getVideoTracks().length > 0;
  return (
    <View className="flex-1 items-center justify-center overflow-hidden" style={{ backgroundColor: callColors.panel, borderRadius: big ? 0 : 18 }}>
      {showing && person.stream ? (
        <View style={StyleSheet.absoluteFill}>
          <CallVideo stream={person.stream} streamKey={person.streamKey} />
        </View>
      ) : (
        <ChatAvatar name={person.name} size={big ? 132 : 72} />
      )}
      {/* Alone on the screen, the person is named at the top instead. */}
      <View className="absolute bottom-[10px] left-[10px] right-[10px] flex-row items-center gap-inline" style={{ display: big ? "none" : "flex" }}>
        <View className="max-w-full flex-row items-center gap-inline rounded-full px-[10px] py-[4px]" style={{ backgroundColor: callColors.chip }}>
          {person.muted ? <SymbolView {...symbolProps("mic.slash.fill", { android: "mic_off" })} size={14} tintColor={callColors.ink} /> : null}
          <Text numberOfLines={1} className="shrink text-[13px] font-medium" style={{ color: callColors.ink }}>
            {person.linked ? person.name : `${person.name} · connecting…`}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** A voice or video call with the people in one chat; browsers on the web app join the same call. */
export default function CallScreen() {
  const params = useLocalSearchParams<{ chatId: string; name?: string; video?: string; joining?: string }>();
  const chatId = params.chatId;
  const video = params.video === "1";
  const joining = params.joining === "1";
  const title = params.name ?? "Call";
  const insets = useSafeAreaInsets();
  const { setInCall, settle, list } = useChats();
  const [view, setView] = useState<CallView>(START);
  const [problem, setProblem] = useState<string | null>(callKit ? null : "Calls need the newest version of the app on this phone. Update the app, then call again. Messages work as usual.");
  // Where sound cannot be moved between earpiece and loudspeaker, the control switches it on and off instead.
  const [speaker, setSpeaker] = useState(video || !callSound.routes);
  const [, beat] = useState(0);
  const engine = useRef<CallEngine | null>(null);
  const refreshList = list.refresh;

  useEffect(() => {
    const kit = callKit;
    if (!kit) return;
    let closed = false;
    let room: CallRoom | null = null;
    let stopBell: (() => void) | null = null;
    let ended = false;
    setInCall(true);

    const finish = (alone: boolean) => {
      if (ended) return;
      ended = true;
      callSound.stop();
      room?.leave();
      stopBell?.();
      setInCall(false);
      // The starter's call ends with them; the last person out closes a call its starter already left.
      endChatCall({ chatId, last: alone }).then(() => refreshList(), () => undefined);
    };

    void (async () => {
      try {
        const setup = await startChatCall({ chatId, video });
        if (closed) {
          void endChatCall({ chatId, last: false }).catch(() => undefined);
          return;
        }
        settle(setup.call.id);
        const outgoing = setup.call.mine;
        const made = new CallEngine({
          kit,
          me: setup.me,
          servers: setup.iceServers,
          video,
          // Someone who joins a call that nobody is in any more is told so sooner than a caller waiting for an answer.
          waitMs: outgoing ? WAIT_MS : 20_000,
          send: (signal) => room?.send(signal),
          onView: (next) => {
            if (closed && next.phase !== "ended") return;
            setView(next);
            if (next.phase === "live") callSound.answered();
            if (next.phase === "ended") finish(made.alone);
          },
        });
        engine.current = made;
        callSound.start(video, outgoing);
        callSound.speaker(video);
        await made.open();
        if (closed) return;
        room = joinCallRoom(setup.room, (signal) => made.receive(signal as Signal), () => made.announce());
        // The chat rings when its call changes: a call ended by its starter ends here too.
        stopBell = listenToChat(chatId, (event) => {
          if (event === "chat_changed") return;
          getChatCall({ chatId }).then((now) => {
            if (!now.call) made.leave("The call was ended");
          }, () => undefined);
        });
      } catch {
        if (!closed) setProblem("The call could not be started. Check your connection and try again.");
        callSound.stop();
        setInCall(false);
      }
    })();

    return () => {
      closed = true;
      const made = engine.current;
      engine.current = null;
      if (made) {
        const alone = made.alone;
        made.leave();
        finish(alone);
      } else {
        callSound.stop();
        setInCall(false);
      }
    };
  }, [chatId, video, refreshList, setInCall, settle]);

  // The clock, once someone is linked.
  const live = view.since !== null && view.phase !== "ended";
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => beat((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [live]);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);

  // An ended call says why for a moment, then closes by itself.
  const over = view.phase === "ended";
  useEffect(() => {
    if (!over) return;
    success();
    const timer = setTimeout(close, 1400);
    return () => clearTimeout(timer);
  }, [over, close]);

  const hangUp = () => {
    if (engine.current) engine.current.leave();
    else close();
  };

  const people = view.people;
  const one = people.length === 1 ? people[0] : undefined;
  const status = view.phase === "live" && view.since ? clock((Date.now() - view.since) / 1000) : phaseLabel(view, joining);
  const selfView = !!view.local && !view.cameraOff;
  const fullPicture = !!one && !!one.stream && !one.cameraOff && one.stream.getVideoTracks().length > 0;

  return (
    <View className="flex-1" style={{ backgroundColor: callColors.scene }}>
      <StatusBar style="light" />
      {people.map((person) => (person.stream ? <CallAudio key={person.id} stream={person.stream} streamKey={person.streamKey} silent={!callSound.routes && !speaker} /> : null))}

      {/* The people: one fills the screen, more share it. */}
      <View style={StyleSheet.absoluteFill}>
        {one ? (
          <Tile person={one} big />
        ) : people.length > 1 ? (
          <View className="flex-1 flex-row flex-wrap gap-stack px-stack" style={{ paddingTop: insets.top + 96, paddingBottom: insets.bottom + 168 }}>
            {people.map((person) => (
              <View key={person.id} style={{ width: people.length > 2 ? "48%" : "100%", flexGrow: 1, minHeight: 120 }}>
                <Tile person={person} big={false} />
              </View>
            ))}
          </View>
        ) : (
          <View className="flex-1 items-center justify-center">
            {!problem && !over ? (
              <>
                <Ripple delay={0} size={148} />
                <Ripple delay={800} size={148} />
                <Ripple delay={1600} size={148} />
              </>
            ) : null}
            <ChatAvatar name={title} size={148} />
          </View>
        )}
      </View>

      {/* Who and how long, over a shade so it reads on any picture. */}
      <View pointerEvents="none" className="items-center gap-inline px-margin pb-item" style={{ paddingTop: insets.top + 16, backgroundColor: fullPicture || people.length > 1 ? callColors.veil : "transparent" }}>
        <Text accessibilityRole="header" className="text-center text-[24px] font-bold leading-[30px]" style={{ color: callColors.ink }}>
          {one ? one.name : title}
        </Text>
        <Text accessibilityLiveRegion="polite" className="text-center text-[16px] leading-[22px]" style={{ color: callColors.dim, fontVariant: ["tabular-nums"] }}>
          {problem ? "Call unavailable" : status}
          {one?.muted && view.phase === "live" ? " · muted" : ""}
        </Text>
        {one && one.name !== title ? (
          <Text className="text-center text-[13px]" style={{ color: callColors.dim }}>
            {title}
          </Text>
        ) : null}
      </View>

      {selfView && view.local ? (
        <View className="absolute right-[16px] overflow-hidden rounded-[16px]" style={{ top: insets.top + 110, width: 108, height: 156, backgroundColor: callColors.panel, borderWidth: 1, borderColor: callColors.edge }}>
          <CallVideo stream={view.local} streamKey={view.localKey} mirror={view.front} front />
        </View>
      ) : null}

      <View className="absolute bottom-0 left-0 right-0 gap-item px-inset" style={{ paddingBottom: insets.bottom + 20 }}>
        {problem || view.notice ? (
          <View className="rounded-[14px] px-inset py-item" style={{ backgroundColor: callColors.bar }}>
            <Text className="text-center text-[15px] leading-[21px]" style={{ color: callColors.ink }}>
              {problem ?? view.notice}
            </Text>
          </View>
        ) : null}
        <View className="flex-row flex-wrap items-start justify-center gap-stack rounded-[28px] px-stack py-inset" style={{ backgroundColor: callColors.bar }}>
          {!problem ? (
            <>
              <Control
                icon={speaker ? "speaker.wave.3.fill" : "speaker.slash.fill"}
                android={speaker ? "volume_up" : "volume_off"}
                label={callSound.routes ? "Speaker" : "Sound"}
                on={speaker}
                onPress={() => {
                  callSound.speaker(!speaker);
                  setSpeaker(!speaker);
                }}
              />
              <Control icon={view.cameraOff ? "video.slash.fill" : "video.fill"} android={view.cameraOff ? "videocam_off" : "videocam"} label="Camera" on={!view.cameraOff} onPress={() => void engine.current?.toggleCamera()} />
              <Control icon={view.muted ? "mic.slash.fill" : "mic.fill"} android={view.muted ? "mic_off" : "mic"} label={view.muted ? "Unmute" : "Mute"} on={view.muted} onPress={() => engine.current?.toggleMute()} />
              {selfView ? <Control icon="arrow.triangle.2.circlepath.camera.fill" android="cameraswitch" label="Flip" onPress={() => void engine.current?.flipCamera()} /> : null}
            </>
          ) : null}
          <Control icon="phone.down.fill" android="call_end" label={problem ? "Close" : "End"} danger onPress={hangUp} />
        </View>
      </View>
    </View>
  );
}
