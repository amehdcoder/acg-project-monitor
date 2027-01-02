import { router, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef } from "react";
import { FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { homeHeaderLeft } from "@/components/back-button";
import { ChatAvatar } from "@/components/chat-avatar";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { type Chat, useChats } from "@/lib/chat";
import { listTime, unreadLabel } from "@/lib/chat-core";
import { useProject } from "@/lib/project";
import { symbolProps } from "@/lib/symbols";
import { callColors, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const openCall = (chat: Chat) =>
  router.push({ pathname: "/call", params: { chatId: chat.id, name: chat.name, video: chat.call?.video ? "1" : "0", joining: "1" } });

function ChatRow({ chat }: { chat: Chat }) {
  const c = useThemeColors();
  const unread = chat.unread > 0;
  const last = chat.last;
  const people = chat.members === 1 ? "1 member" : `${chat.members} members`;
  const line = last ? `${last.mine ? "You" : last.senderName.split(" ")[0]}: ${last.text}` : (chat.description ?? people);
  return (
    <View className="overflow-hidden rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${chat.name}. ${unread ? `${chat.unread} unread. ` : ""}${line}`}
        onPress={() => router.push({ pathname: "/chat/[id]", params: { id: chat.id, name: chat.name } })}
        className="min-h-[76px] flex-row items-center gap-item px-inset py-item active:bg-muted"
      >
        <ChatAvatar name={chat.name} imageUrl={chat.iconUrl} />
        <View className="flex-1 gap-inline">
          <View className="flex-row items-start gap-stack">
            <Text className="flex-1 text-[17px] font-semibold leading-[22px]">{chat.name}</Text>
            {last ? <Text className={cn("pt-[2px] text-[13px]", unread ? "font-semibold text-primary" : "text-muted-foreground")}>{listTime(last.at, new Date())}</Text> : null}
          </View>
          <View className="flex-row items-center gap-stack">
            <Text numberOfLines={2} className={cn("flex-1 text-[15px] leading-[20px]", unread ? "text-foreground" : "text-muted-foreground")}>
              {line}
            </Text>
            {unread ? (
              <View className="min-h-[24px] min-w-[24px] items-center justify-center rounded-full bg-primary px-[7px]">
                <Text className="text-[13px] font-bold text-primary-foreground">{unreadLabel(chat.unread)}</Text>
              </View>
            ) : null}
          </View>
          {chat.official ? <Text className="text-[13px] font-medium text-primary">Official staff channel</Text> : null}
        </View>
        <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
      </Pressable>
      {chat.call ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Join the ${chat.call.video ? "video" : "voice"} call in ${chat.name}`}
          onPress={() => openCall(chat)}
          className="min-h-[48px] flex-row items-center gap-item border-t border-border px-inset py-stack active:bg-muted"
        >
          <SymbolView {...symbolProps(chat.call.video ? "video.fill" : "phone.fill", { android: chat.call.video ? "videocam" : "call" })} size={20} tintColor={callColors.accept} />
          <Text className="flex-1 text-[15px] leading-[20px]">{chat.call.mine ? "Your call is running" : `${chat.call.startedByName} started a ${chat.call.video ? "video" : "voice"} call`}</Text>
          <Text className="text-[15px] font-semibold text-primary">Join</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Chat: the open project's conversations, most recent first, as a messaging app lists them. */
export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { current } = useProject();
  const { list, chats } = useChats();

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void list.refresh();
    }, [list.refresh]),
  );

  return (
    <>
      <Stack.Screen options={{ title: "Chat", headerLeft: homeHeaderLeft }} />
      <FlatList
        className="bg-background"
        data={list.loading || list.failed ? [] : chats}
        keyExtractor={(chat) => chat.id}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => void list.refresh()} />}
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? 8 : 12,
          paddingBottom: clearance + insets.bottom + 32,
          paddingHorizontal: 20,
          gap: 8,
          flexGrow: 1,
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
        ListHeaderComponent={
          <View className="gap-item pb-item">
            <ProjectSwitcher detail="Messages and calls with this project's team" />
            {list.offline && list.data ? <SavedCopyNote /> : null}
          </View>
        }
        ListEmptyComponent={
          !current ? (
            <EmptyState systemImage="bubble.left.and.bubble.right" title="No project to chat in yet" description="Chat opens as soon as an administrator adds you to a project." />
          ) : list.loading ? (
            <ListSkeleton rows={4} />
          ) : list.failed ? (
            <LoadProblem what="Your chats" onRetry={() => void list.refresh()} />
          ) : (
            <EmptyState
              systemImage="bubble.left.and.bubble.right"
              title="No chats in this project yet"
              description={`A chat appears here as soon as an administrator adds you to one of ${current.name}'s chat groups on the web.`}
              action={{ label: "Check again", onPress: () => void list.refresh() }}
            />
          )
        }
        renderItem={({ item }) => <ChatRow chat={item} />}
      />
    </>
  );
}
