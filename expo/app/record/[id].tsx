import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef } from "react";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getBeneficiary, getRecordsSetup } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { OPEN_ACCESS } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Row =
  | { kind: "service"; id: string; title: string; detail: string; status: string | null; result: string | null; waiting: boolean }
  | { kind: "referral"; id: string; title: string; detail: string; status: string }
  | { kind: "visit"; id: string; title: string; detail: string; note: string | null; waiting: boolean }
  | { kind: "field"; id: string; label: string; value: string }
  | { kind: "none"; id: string; text: string };

export default function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const record = useSaved(id ? `record:${id}` : null, () => getBeneficiary({ id }));
  const all = useEntries();
  const waiting = useMemo(() => listOf(all, "ready"), [all]);

  // A service recorded on the next screen shows as soon as this one is back in view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void record.refresh();
    }, [record.refresh]),
  );

  const person = record.data;
  const projectId = person?.projectId ?? null;
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId: projectId ?? "" }));
  const access = setup.data?.access ?? OPEN_ACCESS;
  const sections = useMemo(() => {
    if (!person) return [];
    const queued: Row[] = waiting
      .filter((item) => item.kind === "service" && item.payload?.["beneficiaryId"] === person.id)
      .map((item) => ({
        kind: "service",
        id: item.id,
        title: item.title,
        detail: formatDay(String(item.payload?.["serviceDate"] ?? "")),
        status: null,
        result: null,
        waiting: true,
      }));
    const services: Row[] = person.services.map((service) => ({
      kind: "service",
      id: service.id,
      title: service.serviceName ?? service.componentLabel,
      detail: `${formatDay(service.serviceDate)} · ${service.componentLabel}`,
      status: service.status,
      result: service.result,
      waiting: false,
    }));
    const allServices = [...queued, ...services];
    const out: { title: string; data: Row[] }[] = [
      { title: "Services", data: allServices.length ? allServices : [{ kind: "none", id: "no-services", text: "No services recorded yet." }] },
    ];
    const queuedVisits: Row[] = waiting
      .filter((item) => item.kind === "followup" && item.payload?.["beneficiaryId"] === person.id)
      .map((item) => ({ kind: "visit", id: item.id, title: item.detail ?? "Follow-up", detail: formatDay(String(item.payload?.["visitedOn"] ?? "")), note: null, waiting: true }));
    const visits: Row[] = (person.followUps ?? []).map((visit) => ({
      kind: "visit",
      id: visit.id,
      title: visit.outcomeLabel,
      detail: [
        visit.open ? (visit.dueDate ? `Visit due ${formatDay(visit.dueDate)}` : "Visit requested") : formatDay(visit.visitedOn),
        visit.visitorName,
        visit.nextAppointmentDate ? `next ${formatDay(visit.nextAppointmentDate)}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      note: visit.notes,
      waiting: false,
    }));
    const allVisits = [...queuedVisits, ...visits];
    if (allVisits.length) out.push({ title: "Follow-ups", data: allVisits });
    const queuedReferrals: Row[] = waiting
      .filter((item) => item.kind === "referral" && item.payload?.["beneficiaryId"] === person.id)
      .map((item) => ({ kind: "referral", id: item.id, title: item.detail ?? "Referral", detail: formatDay(String(item.payload?.["referralDate"] ?? "")), status: "due" }));
    if (person.referrals.length || queuedReferrals.length) {
      out.push({
        title: "Referrals",
        data: [...queuedReferrals, ...person.referrals.map((referral): Row => ({
          kind: "referral",
          id: referral.id,
          title: referral.referredTo,
          detail: [formatDay(referral.referralDate), referral.reason].filter(Boolean).join(" · "),
          status: referral.status,
        }))],
      });
    }
    for (const section of person.details) {
      out.push({ title: section.section, data: section.fields.map((field, i) => ({ kind: "field", id: `${section.section}-${i}`, label: field.label, value: /^\d{4}-\d{2}-\d{2}$/.test(field.value) ? formatDay(field.value) : field.value })) });
    }
    return out;
  }, [person, waiting]);

  if (record.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton />
      </View>
    );
  }
  if (!person) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="This record" onRetry={record.refresh} />
      </View>
    );
  }

  const canRefer = access.refer === true;
  const canAct = access.recordService || access.documentFollowUp || canRefer;
  const several = [access.recordService, access.documentFollowUp, canRefer].filter(Boolean).length > 2;
  const barHeight = canAct ? 44 + 24 + insets.bottom : insets.bottom;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: "" }} />
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={record.refreshing} onRefresh={record.refresh} />}
        contentContainerStyle={{ paddingBottom: barHeight + 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          <View className="gap-stack px-margin pb-inset pt-stack">
            {record.offline ? <SavedCopyNote /> : null}
            <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px]">
              {person.fullName}
            </Text>
            <Text selectable className="text-[15px] text-muted-foreground" style={{ fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) }}>
              {person.caseId}
            </Text>
            <View className="flex-row flex-wrap items-center gap-stack pt-inline">
              <StatusTag value={person.status} />
              {person.riskLevel ? <StatusTag value={person.riskLevel} /> : null}
            </View>
            {person.place ? <Text className="text-[15px] text-muted-foreground">{person.place}</Text> : null}
            {person.nextFollowUpDate ? (
              <View className="mt-stack flex-row items-baseline justify-between rounded-control bg-card px-inset py-item">
                <Text className="text-[15px] text-muted-foreground">Next follow-up</Text>
                <Text className="text-[17px] font-semibold" style={{ fontVariant: ["tabular-nums"] }}>
                  {formatDay(person.nextFollowUpDate)}
                </Text>
              </View>
            ) : null}
            {setup.data?.livelihood ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/record/pathway", params: { id: person.id, projectId: person.projectId } })}
                className="mt-stack min-h-[56px] flex-row items-center gap-item rounded-control bg-card px-inset py-stack active:bg-muted"
              >
                <SymbolView {...symbolProps("leaf")} size={22} tintColor={c.primary} />
                <View className="flex-1 gap-inline">
                  <Text className="text-[17px] font-semibold">Livelihood pathway</Text>
                  <Text className="text-[13px] text-muted-foreground">Assessment, selection, home visit and stages</Text>
                </View>
                <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
              </Pressable>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" className="px-margin pb-stack pt-group text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
            {section.title}
          </Text>
        )}
        renderItem={({ item, index, section }) => {
          const line = index < section.data.length - 1 ? "border-b-hairline border-border" : "";
          if (item.kind === "none") return <Text className="px-margin py-stack text-[15px] text-muted-foreground">{item.text}</Text>;
          if (item.kind === "field") {
            return (
              <View className={`mx-margin gap-inline py-item ${line}`}>
                <Text className="text-[13px] text-muted-foreground">{item.label}</Text>
                <Text selectable className="text-[17px]">
                  {item.value}
                </Text>
              </View>
            );
          }
          if (item.kind === "visit") {
            return (
              <View className={`mx-margin flex-row items-start gap-item py-item ${line}`}>
                <View className="flex-1 gap-inline">
                  <Text className="text-[17px]">{item.title}</Text>
                  <Text className="text-[13px] text-muted-foreground">{item.detail}</Text>
                  {item.note ? <Text className="text-[15px]">{item.note}</Text> : null}
                </View>
                {item.waiting ? <StatusTag value="due" label="Ready to send" /> : null}
              </View>
            );
          }
          return (
            <View className={`mx-margin flex-row items-start gap-item py-item ${line}`}>
              <View className="flex-1 gap-inline">
                <Text className="text-[17px]">{item.title}</Text>
                <Text className="text-[13px] text-muted-foreground">{item.detail}</Text>
                {item.kind === "service" && item.result ? <Text className="text-[15px]">{item.result}</Text> : null}
              </View>
              {item.kind === "service" && item.waiting ? <StatusTag value="due" /> : item.status ? <StatusTag value={item.status} /> : null}
            </View>
          );
        }}
      />
      {canAct ? (
        <View className="absolute bottom-0 left-0 right-0 flex-row gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {access.recordService ? (
            <Button className="flex-1" onPress={() => router.push({ pathname: "/record/service", params: { beneficiaryId: person.id, projectId: person.projectId, name: person.fullName } })}>
              {several ? "Service" : "Record a service"}
            </Button>
          ) : null}
          {access.documentFollowUp ? (
            <Button className="flex-1" variant={access.recordService ? "tinted" : "default"} onPress={() => router.push({ pathname: "/record/follow-up", params: { beneficiaryId: person.id, projectId: person.projectId, name: person.fullName } })}>
              Follow-up
            </Button>
          ) : null}
          {canRefer ? (
            <Button className="flex-1" variant={access.recordService || access.documentFollowUp ? "tinted" : "default"} onPress={() => router.push({ pathname: "/record/referral", params: { beneficiaryId: person.id, projectId: person.projectId, name: person.fullName } })}>
              Refer
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
