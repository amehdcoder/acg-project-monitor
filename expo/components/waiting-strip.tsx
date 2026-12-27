import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** The register's gold strip: how many finished entries are still on this phone only. Gone when everything is sent. */
export function WaitingStrip() {
  const items = listOf(useEntries(), "ready");
  const c = useThemeColors();
  if (items.length === 0) return null;
  const refused = items.filter((item) => item.refused !== null).length;
  const line = items.length === 1 ? "1 entry ready to send" : `${items.length} entries ready to send`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${line}. Opens Ready to send.`}
      onPress={() => router.push("/forms/ready")}
      className="mx-margin mb-inset min-h-[52px] flex-row items-center gap-item rounded-control bg-accent px-inset py-item active:opacity-80"
    >
      <SymbolView {...symbolProps("icloud.and.arrow.up")} size={22} tintColor={c.accentForeground} />
      <View className="flex-1">
        <Text className="text-[17px] font-semibold text-accent-foreground">{line}</Text>
        <Text className="text-[13px] text-accent-foreground">{refused ? `${refused} not accepted. Tap to see why.` : "Tap to choose what to send."}</Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.accentForeground} />
    </Pressable>
  );
}
