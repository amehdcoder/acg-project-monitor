import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatAvatar } from "@/components/chat-avatar";
import { Text } from "@/components/ui/Text";
import { useChats } from "@/lib/chat";
import { impact } from "@/lib/haptics";
import { callSound } from "@/lib/rtc";
import { symbolProps } from "@/lib/symbols";
import { callColors } from "@/lib/theme";

/** Rings over whatever screen is open when someone starts a call in one of the person's chats. */
export function IncomingCallHost() {
  const insets = useSafeAreaInsets();
  const { incoming, settle } = useChats();
  const callId = incoming?.call.id;

  useEffect(() => {
    if (!callId) return;
    callSound.ring();
    return () => callSound.stopRing();
  }, [callId]);

  if (!incoming) return null;
  const { chat, call } = incoming;
  const answer = (video: boolean) => {
    impact();
    settle(call.id);
    router.push({ pathname: "/call", params: { chatId: chat.id, name: chat.name, video: video ? "1" : "0", joining: "1" } });
  };
  const decline = () => {
    impact();
    settle(call.id);
  };
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(140)}
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: callColors.scene, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 40, zIndex: 50 }]}
    >
      <View className="flex-1 items-center gap-item px-margin">
        <Text className="text-[15px] font-medium" style={{ color: callColors.dim }}>
          Incoming {call.video ? "video" : "voice"} call
        </Text>
        <View className="mt-group">
          <ChatAvatar name={call.startedByName} size={128} />
        </View>
        <Text accessibilityRole="header" className="mt-item text-center text-[30px] font-bold leading-[36px]" style={{ color: callColors.ink }}>
          {call.startedByName}
        </Text>
        <Text className="text-center text-[17px] leading-[22px]" style={{ color: callColors.dim }}>
          {chat.name}
        </Text>
      </View>
      <View className="flex-row items-start justify-around px-margin">
        <View className="items-center gap-stack">
          <Pressable accessibilityRole="button" accessibilityLabel="Decline the call" onPress={decline} className="h-[72px] w-[72px] items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: callColors.end }}>
            <SymbolView {...symbolProps("phone.down.fill", { android: "call_end" })} size={32} tintColor={callColors.ink} />
          </Pressable>
          <Text className="text-[15px]" style={{ color: callColors.ink }}>
            Decline
          </Text>
        </View>
        {call.video ? (
          <View className="items-center gap-stack">
            <Pressable accessibilityRole="button" accessibilityLabel="Answer with sound only" onPress={() => answer(false)} className="h-[72px] w-[72px] items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: callColors.panel }}>
              <SymbolView {...symbolProps("phone.fill", { android: "call" })} size={30} tintColor={callColors.ink} />
            </Pressable>
            <Text className="text-[15px]" style={{ color: callColors.ink }}>
              Sound only
            </Text>
          </View>
        ) : null}
        <View className="items-center gap-stack">
          <Pressable accessibilityRole="button" accessibilityLabel="Answer the call" onPress={() => answer(call.video)} className="h-[72px] w-[72px] items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: callColors.accept }}>
            <SymbolView {...symbolProps(call.video ? "video.fill" : "phone.fill", { android: call.video ? "videocam" : "call" })} size={32} tintColor={callColors.ink} />
          </Pressable>
          <Text className="text-[15px]" style={{ color: callColors.ink }}>
            Answer
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}
