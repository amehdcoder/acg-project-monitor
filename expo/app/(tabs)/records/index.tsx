import { router, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { homeHeaderLeft } from "@/components/back-button";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { ProjectSwitcher } from "@/components/project-switcher";
import { ListSkeleton, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { WaitingStrip } from "@/components/waiting-strip";
import { getRecordsSetup, listLivelihoodWork, listRecordsWork } from "@/lib/api.gen";
import { useHome } from "@/lib/home";
import { useProject } from "@/lib/project";
import { LIVELIHOOD_LISTS, type LivelihoodListKey } from "@/lib/livelihood-core";
import { OPEN_ACCESS, WORK_LISTS, type WorkListKey } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Row {
  key: string;
  label: string;
  detail: string;
  icon: SFSymbol;
  android: AndroidSymbol;
  count?: number | null;
  /** Draws the count as something that needs attention when it is above zero. */
  urgent?: boolean;
  onPress: () => void;
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  const c = useThemeColors();
  if (rows.length === 0) return null;
  return (
    <View className="gap-stack">
      <Text accessibilityRole="header" className="text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
        {title}
      </Text>
      <View className="gap-stack">
        {rows.map((row) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={typeof row.count === "number" ? `${row.label}, ${row.count}` : row.label}
            onPress={row.onPress}
            className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:bg-muted"
          >
            <SymbolView {...symbolProps(row.icon, { android: row.android })} size={26} tintColor={c.primary} />
            <View className="flex-1 gap-inline">
              <Text className="text-[17px] font-semibold">{row.label}</Text>
              <Text className="text-[13px] text-muted-foreground">{row.detail}</Text>
            </View>
            {typeof row.count === "number" ? (
              <Text
                className={row.count > 0 && row.urgent ? "text-[19px] font-bold text-destructive" : row.count > 0 ? "text-[19px] font-bold text-primary" : "text-[17px] font-semibold text-muted-foreground"}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {row.count}
              </Text>
            ) : null}
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Records: what there is to follow up, what this account may record, and the register, for one project. */
export default function RecordsScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const home = useHome();
  // Records follows the project open in the app: the same one Forms shows.
  const { projects, current } = useProject();
  const project = current?.recordsEnabled ? current : null;
  const elsewhere = projects.some((item) => item.recordsEnabled);

  const id = project?.id ?? null;
  const setup = useSaved(id ? `setup:${id}` : null, () => getRecordsSetup({ projectId: id ?? "" }));
  const access = setup.data?.access ?? OPEN_ACCESS;
  const lists = setup.data !== null && access.workLists;
  const work = useSaved(id && lists ? `work:${id}:counts` : null, () => listRecordsWork({ projectId: id ?? "" }));
  const livelihood = setup.data?.livelihood ?? null;
  const pathways = useSaved(id && livelihood ? `livelihood-work:${id}:counts` : null, () => listLivelihoodWork({ projectId: id ?? "" }));

  // Counts move as colleagues record services and visits: read them again whenever the tab comes back into view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void setup.refresh();
      void work.refresh();
      void pathways.refresh();
    }, [setup.refresh, work.refresh, pathways.refresh]),
  );

  if (!project) {
    return (
      <>
        <Stack.Screen options={{ title: "Records", headerLeft: homeHeaderLeft }} />
        {home.loading ? (
          <ListSkeleton />
        ) : current && elsewhere ? (
          <EmptyState
            systemImage="person.2"
            title="No beneficiary records in this project"
            description={`Longitudinal Beneficiary Records is not set up for ${current.name}. Switch to a project that has it.`}
            action={{ label: "Switch project", onPress: () => router.push("/projects") }}
          />
        ) : (
          <EmptyState systemImage="person.2" title="No beneficiary records" description="Records appear here for projects where Longitudinal Beneficiary Records is set up and you are a member." />
        )}
      </>
    );
  }

  const params = { projectId: project.id };
  const counts = work.data?.counts ?? null;
  const days = work.data?.lostAfterDays ?? 28;
  const count = (key: WorkListKey) => (counts ? counts[key] : null);
  const openList = (list: WorkListKey) => router.push({ pathname: "/record/work", params: { ...params, list } });

  const follow: Row[] = lists
    ? [
        { key: "due", label: WORK_LISTS.due.title, detail: "Visits coming up or recently missed", icon: "calendar.badge.clock", android: "event_upcoming", count: count("due"), onPress: () => openList("due") },
        { key: "lost", label: WORK_LISTS.lost.title, detail: `Visit missed more than ${days} days ago`, icon: "person.crop.circle.badge.exclamationmark", android: "person_alert", count: count("lost"), urgent: true, onPress: () => openList("lost") },
        { key: "unserved", label: WORK_LISTS.unserved.title, detail: "Registered, nothing recorded for them", icon: "tray", android: "inbox", count: count("unserved"), onPress: () => openList("unserved") },
      ]
    : [];

  // The order the owner asked for: who finds cases, the cases they find, new people, then what is done for them.
  const record: Row[] = [];
  if (access.registerCdd) {
    record.push({ key: "cdd", label: "Register a CDD", detail: "A community distributor trained for case search", icon: "person.crop.circle.badge.plus", android: "how_to_reg", onPress: () => router.push({ pathname: "/record/cdd-new", params }) });
  }
  if (access.caseSearch) {
    record.push({ key: "case", label: "Document case search", detail: "Potential cases found in the community", icon: "magnifyingglass", android: "search", onPress: () => router.push({ pathname: "/record/case-search", params }) });
  }
  if (access.register) {
    record.push({ key: "register", label: "Register a person", detail: "Add someone new to the register", icon: "person.badge.plus", android: "person_add", onPress: () => router.push({ pathname: "/record/new", params }) });
  }
  if (access.recordService && access.viewRecords) {
    record.push({ key: "service", label: "Record a service", detail: "Choose the person, then what was offered", icon: "cross.case", android: "medical_services", onPress: () => router.push({ pathname: "/record/people", params: { ...params, mode: "service" } }) });
  }
  if (access.documentFollowUp && access.viewRecords) {
    record.push({ key: "followup", label: "Document a follow-up", detail: "A home visit or call-back and what came of it", icon: "figure.walk", android: "directions_walk", onPress: () => router.push({ pathname: "/record/people", params: { ...params, mode: "followup" } }) });
  }
  if (access.refer && access.viewRecords) {
    record.push({ key: "referral", label: "Make a referral", detail: "Send a person to another facility for care", icon: "arrow.triangle.branch", android: "alt_route", onPress: () => router.push({ pathname: "/record/people", params: { ...params, mode: "referral" } }) });
  }

  const register: Row[] = access.viewRecords
    ? [
        { key: "find", label: "Scan card or enter case number", detail: "Open a person's record from their patient card", icon: "qrcode.viewfinder", android: "qr_code_scanner", onPress: () => router.push({ pathname: "/record/find", params }) },
        { key: "people", label: "All records", detail: "Find a person by name or case number", icon: "person.2", android: "group", onPress: () => router.push({ pathname: "/record/people", params }) },
      ]
    : [];

  const owed = pathways.data?.counts ?? null;
  const openPathways = (list: LivelihoodListKey) => router.push({ pathname: "/record/livelihood-work", params: { ...params, list } });
  const livelihoodRow = (key: LivelihoodListKey, icon: SFSymbol, android: AndroidSymbol): Row => ({
    key: `livelihood-${key}`,
    label: LIVELIHOOD_LISTS[key].title,
    detail: LIVELIHOOD_LISTS[key].detail,
    icon,
    android,
    count: owed ? owed[key] : null,
    onPress: () => openPathways(key),
  });
  const grow: Row[] = livelihood
    ? [
        ...(livelihood.access.assess || livelihood.access.manage ? [livelihoodRow("assess", "checklist", "checklist")] : []),
        ...(livelihood.access.verify || livelihood.access.manage ? [livelihoodRow("verify", "house", "home")] : []),
        ...(livelihood.access.recordStage ? [livelihoodRow("stage", "chart.line.uptrend.xyaxis", "trending_up")] : []),
        { key: "pathway", label: "Open a person's pathway", detail: "Assessment, selection, home visit and stages", icon: "leaf", android: "eco", onPress: () => router.push({ pathname: "/record/people", params: { ...params, mode: "pathway" } }) },
      ]
    : [];

  const nothing = setup.data !== null && follow.length + record.length + register.length + grow.length === 0;
  const refreshing = setup.refreshing || work.refreshing || pathways.refreshing || home.refreshing;
  const refresh = () => void Promise.all([setup.refresh(), work.refresh(), pathways.refresh(), home.refresh()]);

  return (
    <>
      <Stack.Screen options={{ title: "Records", headerLeft: homeHeaderLeft }} />
      <ScrollView
        className="bg-background"
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? 8 : 12,
          paddingBottom: clearance + insets.bottom + 32,
          gap: 32,
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
      >
        <View className="gap-item">
          <View className="gap-inline px-margin">
            <ProjectSwitcher detail={project.recordsTitle} />
          </View>
          {setup.offline || (lists && work.offline) || (livelihood && pathways.offline) ? <SavedCopyNote /> : null}
          <WaitingStrip />
        </View>

        {setup.loading ? (
          <ListSkeleton rows={5} />
        ) : nothing ? (
          <Text className="px-margin text-[17px]">Your account is not set up to see or record beneficiary records on this project. An administrator can change that in Amehnities on the web.</Text>
        ) : (
          <View className="gap-group px-margin">
            <Section title="To follow up" rows={follow} />
            <Section title="Record" rows={record} />
            <Section title="Livelihood" rows={grow} />
            <Section title="People" rows={register} />
          </View>
        )}
      </ScrollView>
    </>
  );
}
