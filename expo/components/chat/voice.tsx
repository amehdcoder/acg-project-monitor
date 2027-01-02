// Recording and playing voice notes. Loaded only through `lib/chat-voice`, which checks the phone has the part it needs.
import * as Crypto from "expo-crypto";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { clock } from "@/lib/chat-core";
import type { Outgoing } from "@/lib/chat-send";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Browsers that can record MP4 sound do; it plays on every phone. The rest record WebM, which iPhones cannot play.
const webType = (): string => {
  const recorder = (globalThis as { MediaRecorder?: { isTypeSupported?: (type: string) => boolean } }).MediaRecorder;
  return recorder?.isTypeSupported?.("audio/mp4") ? "audio/mp4" : "audio/webm";
};
const OPTIONS = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, web: { mimeType: Platform.OS === "web" ? webType() : "audio/webm", bitsPerSecond: 64000 } };

/** The bar that replaces the message field while a voice note is recorded: its time, Cancel and Send. */
export function RecorderBar({ onDone, onCancel, onProblem }: { onDone: (out: Outgoing, seconds: number) => void; onCancel: () => void; onProblem: (message: string) => void }) {
  const c = useThemeColors();
  const recorder = useAudioRecorder(OPTIONS);
  const state = useAudioRecorderState(recorder, 250);
  const started = useRef(false);
  const finished = useRef(false);

  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const permission = await requestRecordingPermissionsAsync();
        if (gone) return;
        if (!permission.granted) {
          onProblem("Microphone access is off for Amehnities. Turn it on in the phone's settings to record a voice note.");
          onCancel();
          return;
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (gone) return;
        recorder.record();
        started.current = true;
      } catch {
        if (gone) return;
        onProblem("The microphone could not be started. Try again.");
        onCancel();
      }
    })();
    return () => {
      gone = true;
      if (started.current && !finished.current) void recorder.stop().catch(() => undefined);
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    };
    // Started once, when the bar opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const seconds = state.durationMillis / 1000;
  const stop = async (send: boolean) => {
    if (finished.current) return;
    finished.current = true;
    tick();
    try {
      if (started.current) await recorder.stop();
    } catch {
      // Nothing was recorded; treated as cancelled below.
    }
    const uri = recorder.uri;
    if (!send || !uri || seconds < 0.7) {
      if (send) onProblem("Hold on a little longer: that voice note was too short to send.");
      onCancel();
      return;
    }
    const web = Platform.OS === "web";
    const mime = web ? webType() : "audio/mp4";
    const ext = mime === "audio/webm" ? "webm" : "m4a";
    let size = Math.max(1, Math.round(seconds * 8000));
    if (web) {
      try {
        size = (await (await fetch(uri)).blob()).size || size;
      } catch {
        // The estimate stands.
      }
    }
    const id = Crypto.randomUUID();
    onDone({ uri, file: { id, name: `Voice note ${clock(seconds).replace(":", ".")}.${ext}`, mime, ext, size, capturedAt: new Date().toISOString() } }, seconds);
  };

  return (
    <View className="min-h-[52px] flex-row items-center gap-stack">
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel the voice note" onPress={() => void stop(false)} className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-muted">
        <SymbolView {...symbolProps("trash", { android: "delete" })} size={22} tintColor={c.destructive} />
      </Pressable>
      <View className="min-h-[44px] flex-1 flex-row items-center gap-stack rounded-[22px] bg-input px-inset">
        <View className="h-[10px] w-[10px] rounded-full bg-destructive" />
        <Text className="flex-1 text-[17px] leading-[22px]" style={{ fontVariant: ["tabular-nums"] }}>
          {state.isRecording ? `Recording ${clock(seconds)}` : "Starting…"}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Send the voice note" onPress={() => void stop(true)} className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80">
        <SymbolView {...symbolProps("arrow.up", { android: "arrow_upward" })} size={22} tintColor={c.primaryForeground} />
      </Pressable>
    </View>
  );
}

/** A voice note or other sound in a bubble: play or pause, how far it is, and its length. */
export function VoicePlayer({ url, mine }: { url: string; mine: boolean }) {
  const c = useThemeColors();
  const player = useAudioPlayer(url, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [wide, setWide] = useState(0);
  const total = status.duration > 0 ? status.duration : 0;
  const part = total > 0 ? Math.min(1, status.currentTime / total) : 0;
  const ink = mine ? c.primaryForeground : c.foreground;

  const toggle = () => {
    tick();
    if (status.playing) {
      player.pause();
      return;
    }
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    if (total > 0 && status.currentTime >= total - 0.05) void player.seekTo(0);
    player.play();
  };

  return (
    <View className="min-w-[216px] flex-row items-center gap-stack py-inline">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause the voice note" : "Play the voice note"}
        onPress={toggle}
        className={cn("h-[44px] w-[44px] items-center justify-center rounded-full active:opacity-70", mine ? "bg-primary-foreground/20" : "bg-primary/15")}
      >
        <SymbolView {...symbolProps(status.playing ? "pause.fill" : "play.fill", { android: status.playing ? "pause" : "play_arrow" })} size={22} tintColor={ink} />
      </Pressable>
      <View className="flex-1 gap-inline">
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="Position in the voice note"
          onLayout={(event) => setWide(event.nativeEvent.layout.width)}
          onPress={(event) => (total > 0 && wide > 0 ? void player.seekTo((event.nativeEvent.locationX / wide) * total) : undefined)}
          className="min-h-[24px] justify-center"
        >
          <View className={cn("h-[4px] overflow-hidden rounded-full", mine ? "bg-primary-foreground/30" : "bg-foreground/15")}>
            <View className="h-[4px] rounded-full" style={{ width: `${Math.round(part * 100)}%`, backgroundColor: ink }} />
          </View>
        </Pressable>
        <Text className={cn("text-[12px]", mine ? "text-primary-foreground/80" : "text-muted-foreground")} style={{ fontVariant: ["tabular-nums"] }}>
          {status.playing || status.currentTime > 0 ? clock(status.currentTime) : total > 0 ? clock(total) : "Voice note"}
        </Text>
      </View>
    </View>
  );
}
