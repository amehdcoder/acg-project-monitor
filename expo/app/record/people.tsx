import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { WaitingStrip } from "@/components/waiting-strip";
import { listBeneficiaries, type ListBeneficiariesOutput } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { getRecordsSetup } from "@/lib/api.gen";
import { recordsProjects, useHome } from "@/lib/home";
import { OPEN_ACCESS } from "@/lib/records-core";
import { useLive, useSaved } from "@/lib/saved";
import { fingerprint, mergeRows } from "@/lib/saved-core";
import { useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { readJson, writeJson } from "@/lib/storage";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Person = ListBeneficiariesOutput["records"][number];

type Mode = "open" | "service" | "followup" | "referral" | "pathway";
const TITLE: Record<Mode, string> = { open: "All records", service: "Record a service", followup: "Document a follow-up", referral: "Make a referral", pathway: "Livelihood pathway" };

/** The project's register. Tapping a person opens their record, or goes straight to the form the person came for. */
export default function PeopleScreen() {
  const params = useLocalSearchParams<{ projectId: string; mode?: string }>();
  const mode: Mode = params.mode === "service" || params.mode === "followup" || params.mode === "referral" || params.mode === "pathway" ? params.mode : "open";
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const home = useHome();
  const projects = recordsProjects(home.data);
  const all = useEntries();
  const waiting = useMemo(() => listOf(all, "ready"), [all]);
  const project = projects.find((p) => p.id === params.projectId) ?? null;
  const setup = useSaved(params.projectId ? `setup:${params.projectId}` : null, () => getRecordsSetup({ projectId: params.projectId }));
  const access = setup.data?.access ?? OPEN_ACCESS;
  const register = access.register && mode === "open";

  const open = (person: Person) => {
    if (mode === "service") router.push({ pathname: "/record/service", params: { beneficiaryId: person.id, projectId: params.projectId, name: person.fullName } });
    else if (mode === "followup") router.push({ pathname: "/record/follow-up", params: { beneficiaryId: person.id, projectId: params.projectId, name: person.fullName } });
    else if (mode === "referral") router.push({ pathname: "/record/referral", params: { beneficiaryId: person.id, projectId: params.projectId, name: person.fullName } });
    else if (mode === "pathway") router.push({ pathname: "/record/pathway", params: { id: person.id, projectId: params.projectId } });
    else router.push({ pathname: "/record/[id]", params: { id: person.id } });
  };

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

  // While the register is open it is read again quietly: new and changed people appear, the pages already
  // loaded and the place in the list stay, and nothing moves when the server's answer is the same.
  const seen = useRef<string | null>(null);
  const searchNow = useRef(search);
  searchNow.current = search;
  const quiet = useCallback(async (): Promise<boolean> => {
    if (!project) return true;
    const mine = turn.current;
    const query = searchNow.current.trim();
    try {
      const page = await listBeneficiaries({ projectId: project.id, ...(query ? { search: query } : {}) });
      if (mine !== turn.current) return true;
      const text = `${query}\n${fingerprint(page.records)}`;
      setOffline(false);
      if (text === seen.current) return true;
      seen.current = text;
      setPeople((current) => mergeRows(current, page.records));
      if (!query) void writeJson(`saved:records:${project.id}`, page.records);
      return true;
    } catch {
      return false;
    }
  }, [project?.id]);
  useLive(project ? quiet : null);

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
        <Stack.Screen options={{ title: TITLE[mode] }} />
        {home.loading ? <ListSkeleton /> : <EmptyState systemImage="person.2" title="No beneficiary records" description="Records appear here for projects where Longitudinal Beneficiary Records is set up and you are a member." />}
      </>
    );
  }

  const queued = waiting.filter((item) => item.kind === "beneficiary" && item.payload?.["projectId"] === project.id);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ title: TITLE[mode] }} />
      {mode === "open" ? (
        <HeaderActions
          actions={[
            { icon: "qrcode.viewfinder", label: "Scan card or enter case number", onPress: () => router.push({ pathname: "/record/find", params: { projectId: project.id } }) },
            ...(register ? [{ icon: "plus" as const, label: "Register a person", onPress: () => router.push({ pathname: "/record/new", params: { projectId: project.id } }) }] : []),
          ]}
        />
      ) : null}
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
          paddingBottom: insets.bottom + 32,
          width: "100%",
          maxWidth: 640,
          alignSelf: "center",
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View>
            <View className="gap-item px-margin pb-inset">
              <Text className="text-[15px] text-muted-foreground">{mode === "open" ? project.name : "Choose the person"}</Text>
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
                systemImage="person.2"
                title="No one registered yet"
                description="People you register on this project appear here."
                {...(access.register ? { action: { label: "Register a person", onPress: () => router.push({ pathname: "/record/new", params: { projectId: project.id } }) } } : {})}
              />
            )
          ) : undefined
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator style={{ paddingVertical: 16 }} /> : undefined}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.fullName}, case ${item.caseId}`}
            onPress={() => open(item)}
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
