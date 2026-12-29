import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { formatWhen } from "@/lib/dates";
import { useProjectEntries } from "@/lib/project";
import { listOf } from "@/lib/entries-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** Drafts: forms started and not finalized. Tapping one opens it where the person stopped. */
export default function DraftsScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const drafts = listOf(useProjectEntries(), "draft");
  return (
    <FlatList
      className="bg-background"
      data={drafts}
      keyExtractor={(entry) => entry.id}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      ListEmptyComponent={<EmptyState systemImage="pencil" title="No drafts yet" description="A form you start and leave unfinished is kept here, with or without a connection." action={{ label: "Start new form", onPress: () => router.replace("/forms/start") }} />}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, draft, continue`}
          onPress={() => item.formId && router.push({ pathname: "/form/[id]", params: { id: item.formId, entry: item.id } })}
          className="min-h-[60px] flex-row items-center gap-item px-margin active:bg-muted"
        >
          <SymbolView {...symbolProps("square.and.pencil")} size={24} tintColor={c.primary} />
          <View className={index < drafts.length - 1 ? "flex-1 flex-row items-center gap-item border-b-hairline border-border py-item" : "flex-1 flex-row items-center gap-item py-item"}>
            <View className="flex-1 gap-inline">
              <Text className="text-[17px]">{item.title}</Text>
              <Text className="text-[13px] text-muted-foreground">
                {[item.detail, `Saved ${formatWhen(item.updatedAt)}`].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </View>
        </Pressable>
      )}
    />
  );
}
