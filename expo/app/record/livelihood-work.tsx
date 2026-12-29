import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { listLivelihoodWork, type ListLivelihoodWorkOutput } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { LIVELIHOOD_LISTS, type LivelihoodListKey } from "@/lib/livelihood-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Person = ListLivelihoodWorkOutput["records"][number];

/** One Livelihood follow-up list. Tapping a person opens their pathway, where what is owed is recorded. */
export default function LivelihoodWorkScreen() {
  const params = useLocalSearchParams<{ projectId: string; list: string }>();
  const list: LivelihoodListKey = params.list === "verify" || params.list === "stage" ? params.list : "assess";
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const first = useSaved(params.projectId ? `livelihood-work:${params.projectId}:${list}` : null, () => listLivelihoodWork({ projectId: params.projectId, list }));
  const [extra, setExtra] = useState<Person[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);

  const refresh = useCallback(async () => {
    setExtra([]);
    setNextOffset(undefined);
    await first.refresh();
  }, [first.refresh]);

  // Someone dealt with on the next screen leaves the list as soon as this one is back in view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refresh();
    }, [refresh]),
  );

  const shown = first.data?.records ?? [];
  const people = [...shown, ...extra.filter((p) => !shown.some((other) => other.id === p.id))];
  const following = nextOffset === undefined ? (first.data?.nextOffset ?? null) : nextOffset;
  const more = async () => {
    if (following === null || loadingMore || first.offline) return;
    setLoadingMore(true);
    try {
      const page = await listLivelihoodWork({ projectId: params.projectId, list, offset: following });
      setExtra((current) => [...current, ...page.records.filter((p) => !current.some((other) => other.id === p.id))]);
      setNextOffset(page.nextOffset);
    } catch {
      // The rows already shown stay; reaching the end again tries once more.
    }
    setLoadingMore(false);
  };

  const copy = LIVELIHOOD_LISTS[list];
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: copy.title }} />
      <FlatList
        data={people}
        keyExtractor={(person) => person.id}
        contentInsetAdjustmentBehavior="automatic"
        onEndReached={more}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={first.refreshing} onRefresh={() => void refresh()} />}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 32, width: "100%", maxWidth: 640, alignSelf: "center", flexGrow: 1 }}
        ListHeaderComponent={
          <View>
            {first.data ? <Text className="px-margin pb-inset text-[15px] text-muted-foreground">{copy.intro}</Text> : null}
            {first.offline && first.data ? <SavedCopyNote /> : null}
            {first.loading ? <ListSkeleton /> : null}
            {first.failed ? <LoadProblem what={copy.title} onRetry={() => void refresh()} /> : null}
          </View>
        }
        ListEmptyComponent={first.data ? <EmptyState systemImage="checkmark.circle" title={copy.empty} description={copy.emptyDetail} /> : undefined}
        ListFooterComponent={loadingMore ? <ActivityIndicator style={{ paddingVertical: 16 }} /> : undefined}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.fullName}, case ${item.caseId}, ${item.line}`}
            onPress={() => router.push({ pathname: "/record/pathway", params: { id: item.id, projectId: params.projectId } })}
            className="px-margin active:bg-muted"
          >
            <View className={index < people.length - 1 ? "min-h-[72px] flex-row items-center gap-item border-b-hairline border-border py-item" : "min-h-[72px] flex-row items-center gap-item py-item"}>
              <View className="flex-1 gap-inline">
                <Text className="text-[17px] font-semibold">{item.fullName}</Text>
                <Text className={item.overdue ? "text-[15px] text-destructive" : "text-[15px]"}>{item.line}</Text>
                {item.since ? <Text className="text-[13px] text-muted-foreground">{item.overdue ? `Last given ${formatDay(item.since)}` : `Since ${formatDay(item.since)}`}</Text> : null}
                <Text className="text-[13px] text-muted-foreground" style={{ fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) }}>
                  {item.caseId}
                </Text>
                {item.place ? <Text className="text-[13px] text-muted-foreground">{item.place}</Text> : null}
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
