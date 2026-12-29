import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BOTTOM_BAR, BottomBar } from "@/components/check-row";
import { EmptyState } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getCaseSearch } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { useSaved } from "@/lib/saved";

interface Row {
  id: string;
  name: string;
  detail: string;
  status: string;
  statusLabel: string;
}

/** Case search: the potential cases found most recently, and the way to document a new one. */
export default function CaseSearchScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const insets = useSafeAreaInsets();
  const search = useSaved(projectId ? `casesearch:${projectId}` : null, () => getCaseSearch({ projectId }));
  const all = useEntries();

  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void search.refresh();
    }, [search.refresh]),
  );

  const rows = useMemo<Row[]>(() => {
    const sent = search.data?.cases ?? [];
    const queued: Row[] = listOf(all, "ready")
      .filter((item) => item.kind === "casesearch" && item.payload?.["projectId"] === projectId && !sent.some((found) => found.id === item.id))
      .map((item) => ({ id: item.id, name: item.title, detail: item.detail ?? "", status: "due", statusLabel: "Ready to send" }));
    return [
      ...queued,
      ...sent.map((found) => ({
        id: found.id,
        name: found.fullName,
        detail: [found.conditionLabel, formatDay(found.searchDate), found.community ?? found.facilityName].filter(Boolean).join(" · "),
        status: found.status,
        statusLabel: found.statusLabel,
      })),
    ];
  }, [search.data, all, projectId]);

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={search.data ? rows : []}
        keyExtractor={(row) => row.id}
        refreshControl={<RefreshControl refreshing={search.refreshing} onRefresh={() => void search.refresh()} />}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: BOTTOM_BAR + insets.bottom + 32, width: "100%", maxWidth: 640, alignSelf: "center", flexGrow: 1 }}
        ListHeaderComponent={
          <View>
            {search.data ? <Text className="px-margin pb-inset text-[15px] text-muted-foreground">Potential cases found in the community. A clinician confirms each one before the person is registered.</Text> : null}
            {search.offline && search.data ? <SavedCopyNote /> : null}
            {search.loading ? <ListSkeleton /> : null}
            {search.failed ? <LoadProblem what="Case search" onRetry={() => void search.refresh()} /> : null}
          </View>
        }
        ListEmptyComponent={search.data ? <EmptyState systemImage="magnifyingglass" title="No cases documented yet" description="Potential cases you document appear here." /> : undefined}
        renderItem={({ item, index }) => (
          <View className={index < rows.length - 1 ? "mx-margin min-h-[64px] flex-row items-center gap-item border-b-hairline border-border py-item" : "mx-margin min-h-[64px] flex-row items-center gap-item py-item"}>
            <View className="flex-1 gap-inline">
              <Text className="text-[17px] font-semibold">{item.name}</Text>
              {item.detail ? <Text className="text-[13px] text-muted-foreground">{item.detail}</Text> : null}
            </View>
            <StatusTag value={item.status} label={item.statusLabel} />
          </View>
        )}
      />
      {search.data ? (
        <BottomBar bottomInset={insets.bottom}>
          <Button onPress={() => router.push({ pathname: "/record/case-new", params: { projectId } })}>Document a case</Button>
        </BottomBar>
      ) : null}
    </View>
  );
}
