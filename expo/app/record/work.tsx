import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { listRecordsWork, type ListRecordsWorkOutput } from "@/lib/api.gen";
import { formatDay, today } from "@/lib/dates";
import { dueLine, WORK_LISTS, type WorkListKey } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Person = ListRecordsWorkOutput["records"][number];

const INTRO: Record<WorkListKey, (days: number) => string> = {
  due: (days) => `Visits due in the next 7 days, or missed in the last ${days} days, with no contact since. Longest waiting first.`,
  lost: (days) => `Visit missed more than ${days} days ago with no service or successful visit since. Longest waiting first.`,
  unserved: () => "Registered people with no service recorded. Newest registrations first.",
};

function context(list: WorkListKey, person: Person, now: string): string {
  if (list === "unserved") return person.nextDue ? `No service yet · visit ${formatDay(person.nextDue)}` : "No service recorded yet";
  const due = dueLine(person.nextDue, now) ?? "Marked lost to follow-up";
  return person.lastContact ? `${due} · last seen ${formatDay(person.lastContact)}` : `${due} · never seen`;
}

/** One work list: people to follow up. Tapping a person opens their record, where the visit or service is recorded. */
export default function WorkScreen() {
  const params = useLocalSearchParams<{ projectId: string; list: string }>();
  const list: WorkListKey = params.list === "lost" || params.list === "unserved" ? params.list : "due";
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const first = useSaved(params.projectId ? `work:${params.projectId}:${list}` : null, () => listRecordsWork({ projectId: params.projectId, list }));
  const [extra, setExtra] = useState<Person[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const now = today();

  const refresh = useCallback(async () => {
    setExtra([]);
    setNextOffset(undefined);
    await first.refresh();
  }, [first.refresh]);

  // Someone followed up on the next screen leaves the list as soon as this one is back in view.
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

  const people = [...(first.data?.records ?? []), ...extra.filter((p) => !(first.data?.records ?? []).some((shown) => shown.id === p.id))];
  const following = nextOffset === undefined ? (first.data?.nextOffset ?? null) : nextOffset;
  const more = async () => {
    if (following === null || loadingMore || first.offline) return;
    setLoadingMore(true);
    try {
      const page = await listRecordsWork({ projectId: params.projectId, list, offset: following });
      setExtra((current) => [...current, ...page.records.filter((p) => !current.some((shown) => shown.id === p.id))]);
      setNextOffset(page.nextOffset);
    } catch {
      // The rows already shown stay; reaching the end again tries once more.
    }
    setLoadingMore(false);
  };

  const title = WORK_LISTS[list].title;
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title }} />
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
            {first.data ? <Text className="px-margin pb-inset text-[15px] text-muted-foreground">{INTRO[list](first.data.lostAfterDays)}</Text> : null}
            {first.offline && first.data ? <SavedCopyNote /> : null}
            {first.loading ? <ListSkeleton /> : null}
            {first.failed ? <LoadProblem what={title} onRetry={() => void refresh()} /> : null}
          </View>
        }
        ListEmptyComponent={first.data ? <EmptyState systemImage="checkmark.circle" title={WORK_LISTS[list].empty} description={WORK_LISTS[list].emptyDetail} /> : undefined}
        ListFooterComponent={loadingMore ? <ActivityIndicator style={{ paddingVertical: 16 }} /> : undefined}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.fullName}, case ${item.caseId}, ${context(list, item, now)}`}
            onPress={() => router.push({ pathname: "/record/[id]", params: { id: item.id } })}
            className="px-margin active:bg-muted"
          >
            <View className={index < people.length - 1 ? "min-h-[72px] flex-row items-center gap-item border-b-hairline border-border py-item" : "min-h-[72px] flex-row items-center gap-item py-item"}>
              <View className="flex-1 gap-inline">
                <Text className="text-[17px] font-semibold">{item.fullName}</Text>
                <Text className={list === "lost" ? "text-[15px] text-destructive" : "text-[15px]"}>{context(list, item, now)}</Text>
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
