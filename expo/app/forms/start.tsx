import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { Pressable, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { Text } from "@/components/ui/Text";
import type { BlankForm } from "@/lib/blank-core";
import { useProjectBlanks } from "@/lib/project";
import { formatWhen } from "@/lib/dates";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** Start new form: the blank forms on this phone, grouped by project. Works without a connection. */
export default function StartScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const blanks = useProjectBlanks();

  const sections = useMemo(() => {
    const byProject = new Map<string, { title: string; data: BlankForm[] }>();
    for (const blank of blanks) {
      const section = byProject.get(blank.projectId) ?? { title: blank.projectName, data: [] };
      section.data.push(blank);
      byProject.set(blank.projectId, section);
    }
    return [...byProject.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [blanks]);

  return (
    <SectionList
      className="bg-background"
      sections={sections}
      keyExtractor={(blank) => blank.id}
      stickySectionHeadersEnabled
      contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      ListEmptyComponent={
        <EmptyState
          systemImage="doc.text"
          title="No forms on this phone yet"
          description="Download the forms you need while you have a connection. They then open here any time."
          action={{ label: "Download form", onPress: () => router.replace("/forms/download") }}
        />
      }
      renderSectionHeader={({ section }) => (
        <View className="bg-background px-margin pb-stack pt-item">
          <Text accessibilityRole="header" className="text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
            {section.title}
          </Text>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, start new form`}
          onPress={() => router.push({ pathname: "/form/[id]", params: { id: item.id } })}
          className="min-h-[60px] flex-row items-center gap-item px-margin active:bg-muted"
        >
          <SymbolView {...symbolProps("doc.text")} size={24} tintColor={c.primary} />
          <View className={index < section.data.length - 1 ? "flex-1 flex-row items-center gap-item border-b-hairline border-border py-item" : "flex-1 flex-row items-center gap-item py-item"}>
            <View className="flex-1 gap-inline">
              <Text className="text-[17px]">{item.name}</Text>
              <Text className="text-[13px] text-muted-foreground">Downloaded {formatWhen(item.downloadedAt)}</Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </View>
        </Pressable>
      )}
    />
  );
}
