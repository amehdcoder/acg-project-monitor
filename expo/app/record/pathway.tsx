import * as Crypto from "expo-crypto";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadProblem, SavedCopyNote, StatusTag } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getLivelihoodPathway, getRecordsSetup } from "@/lib/api.gen";
import { formatDay } from "@/lib/dates";
import { NOT_KEPT, saveAndSendNow, useEntries } from "@/lib/entries";
import { listOf } from "@/lib/entries-core";
import { success } from "@/lib/haptics";
import { STEP_LABEL } from "@/lib/livelihood-core";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const STEPS = ["mapped", "verified", "selected"] as const;

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
      {children}
    </Text>
  );
}

/** One person's Graduation pathway: assessment, selection, home verification and each delivery stage, with what this account may record. */
export default function PathwayScreen() {
  const { id, projectId: givenProject } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const pathway = useSaved(id ? `pathway:${id}` : null, () => getLivelihoodPathway({ id }));
  const person = pathway.data;
  const projectId = person?.projectId ?? givenProject ?? null;
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId: projectId ?? "" }));
  const livelihood = setup.data?.livelihood ?? null;
  const all = useEntries();
  const waiting = useMemo(() => listOf(all, "ready").filter((item) => item.payload?.["beneficiaryId"] === id), [all, id]);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  // What was recorded on the next screen shows as soon as this one is back in view.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void pathway.refresh();
    }, [pathway.refresh]),
  );

  if (pathway.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton />
      </View>
    );
  }
  if (!person) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="This pathway" onRetry={pathway.refresh} />
      </View>
    );
  }

  const access = livelihood?.access ?? { assess: false, verify: false, manage: false, recordStage: false };
  const canAssess = access.assess || access.manage;
  const canVerify = access.verify || access.manage;
  const canStep = access.assess || access.verify || access.manage;
  const status = person.status;
  const selected = status === "selected";
  const rejected = status === "not_selected";
  const reached = status ? (rejected ? 1 : STEPS.indexOf(status as (typeof STEPS)[number])) : -1;
  const queued = (kind: string) => waiting.some((item) => item.kind === kind);
  const go = { beneficiaryId: person.id, projectId: person.projectId, name: person.fullName };

  const step = async (next: "mapped" | "verified" | "not_selected", why?: string) => {
    setBusy(true);
    const entryId = Crypto.randomUUID();
    const label = next === "not_selected" ? "Not selected" : STEP_LABEL[next];
    const sent = await saveAndSendNow(
      { id: entryId, kind: "step", title: `${label}: ${person.fullName}`, detail: "Graduation pathway", formId: null, projectId: projectId ?? null },
      { id: entryId, beneficiaryId: person.id, status: next, reason: why ?? null },
    );
    if (sent === null) {
      setBusy(false);
      toast.show({ message: NOT_KEPT });
      return;
    }
    success();
    toast.show({ message: sent ? `Marked ${label?.toLowerCase()}` : "Kept on this phone. Send from Ready to send." });
    setRejecting(false);
    setReason("");
    await pathway.refresh();
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <Stack.Screen options={{ title: "Livelihood pathway" }} />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pathway.refreshing} onRefresh={pathway.refresh} />}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 40, gap: 28, width: "100%", maxWidth: 640, alignSelf: "center" }}
      >
        <View className="gap-stack">
          {pathway.offline ? <SavedCopyNote /> : null}
          <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px]">
            {person.fullName}
          </Text>
          <Text selectable className="text-[15px] text-muted-foreground" style={{ fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) }}>
            {person.caseId}
          </Text>
          <View className="flex-row flex-wrap items-center gap-stack pt-inline">
            <StatusTag value={selected ? "active" : rejected ? "overdue" : status ? "due" : "none"} label={status ? (STEP_LABEL[status] ?? status) : "Not on the pathway yet"} />
            {selected ? <StatusTag value="on_track" label={`${person.percent}% of stages`} /> : null}
          </View>
          {person.owed.map((line) => (
            <Text key={line} className="text-[15px]">
              {line}
            </Text>
          ))}
          {waiting.length ? <Text className="text-[13px] text-muted-foreground">{waiting.length === 1 ? "1 entry for this person is" : `${waiting.length} entries for this person are`} waiting in Ready to send.</Text> : null}
        </View>

        <View className="gap-item">
          <Heading>Vulnerability assessment</Heading>
          <View className="gap-stack rounded-card bg-card p-inset">
            {person.assessment ? (
              <>
                <View className="flex-row items-baseline gap-stack">
                  <Text className="text-[34px] font-bold leading-[40px]" style={{ fontVariant: ["tabular-nums"] }}>
                    {person.assessment.vulnerability}
                  </Text>
                  <Text className="text-[15px] text-muted-foreground">out of 100</Text>
                </View>
                {person.assessment.bandLabel ? <Text className="text-[17px] font-semibold">{person.assessment.bandLabel}</Text> : null}
                <Text className="text-[15px] text-muted-foreground">
                  Readiness {person.assessment.readiness} out of 100 · assessed {formatDay(person.assessment.assessedOn)}
                </Text>
                {person.assessment.package ? <Text className="text-[15px]">Suggested package: {person.assessment.package}</Text> : null}
              </>
            ) : (
              <Text className="text-[15px] text-muted-foreground">No assessment yet. From the record alone this person scores {person.predicted} out of 100.</Text>
            )}
            {queued("assessment") ? <Text className="text-[13px] text-muted-foreground">An assessment is kept on this phone. Its score is worked out when it is sent.</Text> : null}
            {canAssess ? (
              <Button variant={person.assessment ? "tinted" : "default"} onPress={() => router.push({ pathname: "/record/livelihood-assessment", params: go })}>
                {person.assessment ? "Update the assessment" : "Fill in the assessment"}
              </Button>
            ) : null}
          </View>
        </View>

        <View className="gap-item">
          <Heading>Selection</Heading>
          <View className="flex-row gap-stack">
            {STEPS.map((item, index) => {
              const done = reached >= index && !(rejected && item === "selected");
              const refused = rejected && item === "selected";
              return (
                <View key={item} className={`min-h-[72px] flex-1 items-center justify-center gap-inline rounded-control px-stack py-stack ${done ? "bg-primary/15" : refused ? "bg-destructive/15" : "bg-card"}`}>
                  <SymbolView
                    {...(refused ? symbolProps("xmark.circle") : done ? symbolProps("checkmark.circle.fill") : symbolProps("circle", { android: "radio_button_unchecked" }))}
                    size={22}
                    tintColor={refused ? c.destructive : done ? c.primary : c.mutedForeground}
                  />
                  <Text className="text-center text-[13px] font-semibold">{refused ? "Not selected" : STEP_LABEL[item]}</Text>
                </View>
              );
            })}
          </View>
          {rejected && person.reason ? <Text className="text-[15px] text-muted-foreground">Reason: {person.reason}</Text> : null}
          {queued("step") ? <Text className="text-[13px] text-muted-foreground">A step for this person is waiting in Ready to send.</Text> : null}
          {!selected && canStep && !queued("step") ? (
            <View className="gap-stack">
              {!status ? (
                <Button disabled={busy} onPress={() => void step("mapped")}>
                  Mark mapped
                </Button>
              ) : null}
              {status === "mapped" ? (
                <Button disabled={busy} onPress={() => void step("verified")}>
                  Confirm verified
                </Button>
              ) : null}
              {status === "verified" && access.manage && !rejecting ? (
                <Button variant="tinted" disabled={busy} onPress={() => setRejecting(true)}>
                  Not selected
                </Button>
              ) : null}
              {rejecting ? (
                <View className="gap-stack">
                  <Input value={reason} onChangeText={setReason} multiline placeholder="Why was this household not selected?" accessibilityLabel="Why was this household not selected?" />
                  <View className="flex-row gap-stack">
                    <Button className="flex-1" disabled={busy || !reason.trim()} onPress={() => void step("not_selected", reason.trim())}>
                      Confirm not selected
                    </Button>
                    <Button variant="ghost" onPress={() => setRejecting(false)}>
                      Cancel
                    </Button>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
          {status === "verified" || rejected ? <Text className="text-[13px] text-muted-foreground">Selection follows the finished assessment, or a livelihood manager's decision in Amehnities on the web.</Text> : null}
        </View>

        <View className="gap-item">
          <Heading>Home verification</Heading>
          <View className="gap-stack rounded-card bg-card p-inset">
            {person.verification ? (
              <>
                <Text className="text-[17px] font-semibold">{person.verification.findingLabel}</Text>
                <Text className="text-[15px] text-muted-foreground">
                  {[formatDay(person.verification.visitDate), person.verification.verifierName, person.verification.observedScore !== null ? `seen ${person.verification.observedScore} out of 100` : null].filter(Boolean).join(" · ")}
                </Text>
                {person.verification.recommendationLabel ? <Text className="text-[15px]">{person.verification.recommendationLabel}</Text> : null}
              </>
            ) : (
              <Text className="text-[15px] text-muted-foreground">No home visit recorded yet.</Text>
            )}
            {queued("verification") ? <Text className="text-[13px] text-muted-foreground">A home visit is waiting in Ready to send.</Text> : null}
            {canVerify ? (
              <Button variant={person.verification ? "tinted" : "default"} onPress={() => router.push({ pathname: "/record/livelihood-verification", params: { ...go, predicted: String(person.predicted) } })}>
                {person.verification ? "Record another home visit" : "Record a home visit"}
              </Button>
            ) : null}
          </View>
        </View>

        <View className="gap-item">
          <Heading>Delivery stages</Heading>
          {selected ? (
            <>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: person.percent }} className="h-[8px] overflow-hidden rounded-full bg-muted">
                <View className="h-full rounded-full bg-primary" style={{ width: `${person.percent}%` }} />
              </View>
              {person.nextStage ? <Text className="text-[15px] text-muted-foreground">Next step: {person.nextStage}</Text> : <Text className="text-[15px]">Every stage is recorded.</Text>}
              <View className="rounded-card bg-card px-inset">
                {person.stages.map((stage, index) => {
                  const next = stage.stage === person.nextStage;
                  return (
                    <View key={stage.stage} className={index < person.stages.length - 1 ? "min-h-[64px] flex-row items-center gap-item border-b-hairline border-border py-stack" : "min-h-[64px] flex-row items-center gap-item py-stack"}>
                      <SymbolView
                        {...(stage.count > 0 ? symbolProps("checkmark.circle.fill") : symbolProps("circle", { android: "radio_button_unchecked" }))}
                        size={22}
                        tintColor={stage.count > 0 || next ? c.primary : c.mutedForeground}
                      />
                      <View className="flex-1 gap-inline">
                        <Text className={next ? "text-[15px] font-semibold" : "text-[15px]"}>{stage.stage}</Text>
                        {stage.count > 0 ? (
                          <Text className="text-[13px] text-muted-foreground">
                            {stage.count === 1 ? "Recorded once" : `Recorded ${stage.count} times`} · last {formatDay(stage.lastDate)}
                          </Text>
                        ) : null}
                      </View>
                      {access.recordStage && livelihood ? (
                        <Button
                          variant={next ? "default" : "ghost"}
                          accessibilityLabel={`Record ${stage.stage}`}
                          onPress={() => router.push({ pathname: "/record/service", params: { ...go, componentKey: livelihood.componentKey, serviceName: stage.stage } })}
                        >
                          Record
                        </Button>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </>
          ) : (
            <Text className="text-[15px] text-muted-foreground">Delivery stages open once the household is selected.</Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
