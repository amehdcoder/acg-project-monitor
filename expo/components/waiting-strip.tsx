import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useOutbox } from "@/lib/outbox";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** The register's gold strip: how many entries are still on this phone only. Gone when everything is sent. */
export function WaitingStrip() {
  const items = useOutbox();
  const c = useThemeColors();
  if (items.length === 0) return null;
  const refused = items.filter((item) => item.refused !== null).length;
  const line = items.length === 1 ? "1 entry waiting to send" : `${items.length} entries waiting to send`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${line}. Opens the waiting list.`}
      onPress={() => router.push("/outbox")}
      className="mx-margin mb-inset min-h-[52px] flex-row items-center gap-item rounded-control bg-accent px-inset py-item active:opacity-80"
    >
      <SymbolView {...symbolProps("icloud.and.arrow.up")} size={22} tintColor={c.accentForeground} />
      <View className="flex-1">
        <Text className="text-[17px] font-semibold text-accent-foreground">{line}</Text>
        {refused ? <Text className="text-[13px] text-accent-foreground">{refused} need your attention</Text> : null}
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.accentForeground} />
    </Pressable>
  );
}
