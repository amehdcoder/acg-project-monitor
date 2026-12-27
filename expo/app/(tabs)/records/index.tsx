import { router, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { homeHeaderLeft } from "@/components/back-button";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState, HeaderActions, MenuButton } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { WaitingStrip } from "@/components/waiting-strip";
import { listBeneficiaries, type ListBeneficiariesOutput } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { recordsProjects, useHome } from "@/lib/home";
import { useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { readJson, writeJson } from "@/lib/storage";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Person = ListBeneficiariesOutput["records"][number];

export default function RecordsScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const home = useHome();
  const projects = recordsProjects(home.data);
  const all = useEntries();
  const waiting = useMemo(() => listOf(all, "ready"), [all]);
  const [projectId, setProjectId] = useState<string | null>(null);
  const project = projects.find((p) => p.id === projectId) ?? projects[0] ?? null;

  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const turn = useRef(0);

  const load = useCallback(
    async (text: string) => {
      if (!project) return;
      const mine = ++turn.current;
      const query = text.trim();
      const savedKey = `saved:records:${project.id}`;
      try {
        const page = await listBeneficiaries({ projectId: project.id, ...(query ? { search: query } : {}) });
        if (mine !== turn.current) return;
        setPeople(page.records);
        setNextOffset(page.nextOffset);
        setOffline(false);
        setState("ready");
        if (!query) void writeJson(savedKey, page.records);
      } catch {
        if (mine !== turn.current) return;
        // Without signal the register still opens, from the copy saved on the last visit.
        const saved = await readJson<Person[]>(savedKey);
        if (mine !== turn.current) return;
        if (saved) {
          const needle = query.toLowerCase();
          setPeople(needle ? saved.filter((p) => `${p.fullName} ${p.caseId}`.toLowerCase().includes(needle)) : saved);
          setNextOffset(null);
          setOffline(true);
          setState("ready");
        } else {
          setState("failed");
        }
      }
    },
    [project?.id],
  );

  useEffect(() => {
    setState("loading");
    setPeople([]);
    void load("");
    setSearch("");
  }, [load]);

  // The register is shared: reload it whenever the screen comes back into view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void load(search);
    }, [load, search]),
  );

  useEffect(() => {
    if (state === "loading") return;
    const timer = setTimeout(() => void load(search), 350);
    return () => clearTimeout(timer);
    // Only typing starts a search; the other reloads are started where they happen.
  }, [search]);

  const more = async () => {
    if (!project || nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    const mine = turn.current;
    try {
      const query = search.trim();
      const page = await listBeneficiaries({ projectId: project.id, offset: nextOffset, ...(query ? { search: query } : {}) });
      if (mine === turn.current) {
        setPeople((current) => [...current, ...page.records.filter((p) => !current.some((existing) => existing.id === p.id))]);
        setNextOffset(page.nextOffset);
      }
    } catch {
      // The rows already shown stay; reaching the end again tries once more.
    }
    setLoadingMore(false);
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([load(search), home.refresh()]);
    setRefreshing(false);
  };

  if (!project) {
    return (
      <>
        <Stack.Screen options={{ title: "Records", headerLeft: homeHeaderLeft }} />
        {home.loading ? <ListSkeleton /> : <EmptyState title="No beneficiary records" description="Records appear here for projects where Longitudinal Beneficiary Records is set up and you are a member." />}
      </>
    );
  }

  const queued = waiting.filter((item) => item.kind === "beneficiary" && item.payload?.["projectId"] === project.id);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ title: "Records", headerLeft: homeHeaderLeft }} />
      <HeaderActions actions={[{ icon: "plus", label: "Register a person", onPress: () => router.push({ pathname: "/record/new", params: { projectId: project.id } }) }]} />
      <FlatList
        data={state === "ready" ? people : []}
        keyExtractor={(person) => person.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        onEndReached={more}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? 8 : 12,
          paddingBottom: clearance + insets.bottom + 32,
          width: "100%",
          maxWidth: 640,
          alignSelf: "center",
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View>
            <View className="gap-item px-margin pb-inset">
              {projects.length > 1 ? (
                <View className="flex-row">
                  <MenuButton label={project.name} actions={projects.map((p) => ({ label: p.name, onPress: () => setProjectId(p.id) }))} />
                </View>
              ) : (
                <Text className="text-[15px] text-muted-foreground">{project.name}</Text>
              )}
              <Input value={search} onChangeText={setSearch} placeholder="Name or case number" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" accessibilityLabel="Search records by name or case number" />
            </View>
            {offline ? <SavedCopyNote /> : null}
            <WaitingStrip />
            {queued.map((item) => (
              <View key={item.id} className="min-h-[56px] flex-row items-center gap-item px-margin py-item">
                <SymbolView {...symbolProps("icloud.and.arrow.up")} size={24} tintColor={c.accentForeground} />
                <View className="flex-1 gap-inline">
                  <Text className="text-[17px]">{item.title}</Text>
                  <Text className="text-[13px] text-muted-foreground">Registered on this phone, ready to send</Text>
                </View>
              </View>
            ))}
            {state === "loading" ? <ListSkeleton /> : null}
            {state === "failed" ? <LoadProblem what="The register" onRetry={() => void load(search)} /> : null}
          </View>
        }
        ListEmptyComponent={
          state === "ready" && queued.length === 0 ? (
            search.trim() ? (
              <Text className="px-margin py-group text-center text-[15px] text-muted-foreground">No one matches “{search.trim()}”.</Text>
            ) : (
              <EmptyState
                title="No one registered yet"
                description="People you register on this project appear here."
                action={{ label: "Register a person", onPress: () => router.push({ pathname: "/record/new", params: { projectId: project.id } }) }}
              />
            )
          ) : undefined
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator style={{ paddingVertical: 16 }} /> : undefined}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.fullName}, case ${item.caseId}`}
            onPress={() => router.push({ pathname: "/record/[id]", params: { id: item.id } })}
            className="px-margin active:bg-muted"
          >
            <View className={index < people.length - 1 ? "min-h-[64px] flex-row items-center gap-item border-b-hairline border-border py-item" : "min-h-[64px] flex-row items-center gap-item py-item"}>
              <View className="flex-1 gap-inline">
                <Text className="text-[17px] font-semibold">{item.fullName}</Text>
                <Text className="text-[13px] text-muted-foreground" style={{ fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) }}>
                  {item.caseId}
                </Text>
              </View>
              {item.nextFollowUpDate ? (
                <View className="items-end">
                  <Text className="text-[13px] text-muted-foreground">Follow-up</Text>
                  <Text className="text-[15px]" style={{ fontVariant: ["tabular-nums"] }}>
                    {formatDay(item.nextFollowUpDate)}
                  </Text>
                </View>
              ) : item.status !== "active" ? (
                <StatusTag value={item.status} />
              ) : null}
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </View>
          </Pressable>
        )}
      />
    </KeyboardAvoidingView>
  );
}
