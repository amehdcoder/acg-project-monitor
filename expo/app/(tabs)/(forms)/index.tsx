import Constants from "expo-constants";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useBlankForms } from "@/lib/blank-forms";
import { useEntries } from "@/lib/entries";
import { counts } from "@/lib/entries-core";
import { useHome } from "@/lib/home";
import { signOut, useSession } from "@/lib/session";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Item {
  label: string;
  icon: SFSymbol;
  android: AndroidSymbol;
  to: "/forms/start" | "/forms/drafts" | "/forms/ready" | "/forms/sent" | "/forms/download" | "/forms/delete";
  count?: number;
}

/** The home screen: the six things a collector does with forms, laid out as in KoboCollect. */
export default function FormsHome() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const home = useHome();
  const session = useSession();
  const blanks = useBlankForms();
  const total = counts(useEntries());

  const projects = new Set(blanks.map((blank) => blank.projectName));
  const who = home.data?.user.name || session.email || "";
  const where =
    home.data && home.data.projects.length
      ? home.data.projects.length === 1
        ? (home.data.projects[0]?.name ?? "")
        : `${home.data.projects.length} projects`
      : projects.size === 1
        ? [...projects][0]
        : projects.size
          ? `${projects.size} projects`
          : "";

  const items: Item[] = [
    { label: "Drafts", icon: "square.and.pencil", android: "edit_note", to: "/forms/drafts", count: total.draft },
    { label: "Ready to send", icon: "paperplane", android: "send", to: "/forms/ready", count: total.ready },
    { label: "Sent", icon: "checkmark.circle", android: "check_circle", to: "/forms/sent", count: total.sent },
    { label: "Download form", icon: "square.and.arrow.down", android: "download", to: "/forms/download" },
    { label: "Delete form", icon: "trash", android: "delete", to: "/forms/delete" },
  ];

  return (
    <>
      <Stack.Screen options={{ title: "Amehnities" }} />
      <HeaderActions
        actions={[
          {
            icon: "person.circle",
            label: "Account",
            menu: [{ label: "Sign out", icon: "rectangle.portrait.and.arrow.right", destructive: true, onPress: () => void signOut() }],
          },
        ]}
      />
      <ScrollView
        className="bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? 8 : 12,
          paddingHorizontal: 20,
          paddingBottom: clearance + insets.bottom + 32,
          gap: 12,
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
      >
        <View className="gap-inline pb-stack">
          {where ? (
            <Text accessibilityRole="header" className="text-[22px] font-bold leading-[28px]">
              {where}
            </Text>
          ) : null}
          {who ? <Text className="text-[15px] text-muted-foreground">{who}</Text> : null}
        </View>

        {!session.connected ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm your account to send and download"
            onPress={() => router.push("/reconnect")}
            className="min-h-[60px] flex-row items-center gap-item rounded-card bg-accent px-inset py-item active:opacity-80"
          >
            <SymbolView {...symbolProps("exclamationmark.circle", { android: "error" })} size={24} tintColor={c.accentForeground} />
            <Text className="flex-1 text-[15px] text-accent-foreground">Confirm your account to send and download. Everything saved on this phone is still here.</Text>
          </Pressable>
        ) : home.data && !home.data.user.active ? (
          <View className="rounded-card bg-accent px-inset py-item">
            <Text className="text-[15px] text-accent-foreground">This account has been switched off. Ask your administrator to switch it back on.</Text>
          </View>
        ) : home.data && !home.data.user.approved ? (
          <View className="rounded-card bg-accent px-inset py-item">
            <Text className="text-[15px] text-accent-foreground">This account is waiting for an administrator's approval. Forms appear once you are added to a project.</Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start new form"
          onPress={() => router.push("/forms/start")}
          className="min-h-[68px] flex-row items-center gap-item rounded-card bg-primary px-inset py-item active:bg-primary/90"
        >
          <SymbolView {...symbolProps("plus.circle.fill", { android: "add_circle" })} size={30} tintColor={c.primaryForeground} />
          <View className="flex-1">
            <Text className="text-[19px] font-semibold text-primary-foreground">Start new form</Text>
            <Text className="text-[13px] text-primary-foreground">
              {blanks.length === 0 ? "No forms on this phone yet" : blanks.length === 1 ? "1 form on this phone" : `${blanks.length} forms on this phone`}
            </Text>
          </View>
        </Pressable>

        {items.map((item) => (
          <Pressable
            key={item.to}
            accessibilityRole="button"
            accessibilityLabel={item.count === undefined ? item.label : `${item.label}, ${item.count}`}
            onPress={() => router.push(item.to)}
            className="min-h-[60px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:bg-muted"
          >
            <SymbolView {...symbolProps(item.icon, { android: item.android })} size={26} tintColor={c.primary} />
            <Text className="flex-1 text-[17px] font-semibold">{item.label}</Text>
            {item.count !== undefined ? (
              <Text className={item.count && item.to === "/forms/ready" ? "text-[17px] font-bold text-primary" : "text-[17px] font-semibold text-muted-foreground"} style={{ fontVariant: ["tabular-nums"] }}>
                {item.count}
              </Text>
            ) : null}
          </Pressable>
        ))}

        {blanks.length === 0 ? (
          <Text className="pt-stack text-center text-[15px] text-muted-foreground">
            Use Download form while you have a connection. After that, forms can be filled in and kept without one.
          </Text>
        ) : null}
        <Text className="pt-inset text-center text-[13px] text-muted-foreground">Amehnities v{Constants.expoConfig?.version ?? "1.0.0"}</Text>
      </ScrollView>
    </>
  );
}
