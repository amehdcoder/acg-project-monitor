import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { LocationRow } from "@/components/location-row";
import { DateField } from "@/components/native";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getRecordsSetup } from "@/lib/api.gen";
import { today } from "@/lib/dates";
import { saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import { useHome } from "@/lib/home";
import { HOME_FINDINGS, scoreObservation, suggestedFinding, verificationProblem } from "@/lib/livelihood-core";
import type { Position } from "@/lib/location";
import { useSaved } from "@/lib/saved";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** A home verification visit: what the verifier saw at the house, set against what the record predicted. */
export default function LivelihoodVerificationScreen() {
  const { beneficiaryId, projectId, name, predicted: givenPredicted } = useLocalSearchParams<{ beneficiaryId: string; projectId: string; name: string; predicted?: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const home = useHome();
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId }));
  // One id per visit: sending it again after a lost reply can never record it twice.
  const entryId = useRef(Crypto.randomUUID());
  const predicted = Number.isFinite(Number(givenPredicted)) && givenPredicted ? Number(givenPredicted) : null;

  const [date, setDate] = useState(() => new Date());
  const [role, setRole] = useState("livelihood_officer");
  const [verifier, setVerifier] = useState(home.data?.user.name ?? "");
  const [observed, setObserved] = useState<Record<string, string>>({});
  const [finding, setFinding] = useState("");
  const [recommendation, setRecommendation] = useState("enrol");
  const [notes, setNotes] = useState("");
  const [position, setPosition] = useState<Position | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const livelihood = setup.data?.livelihood ?? null;
  const fields = livelihood?.observations ?? [];
  const seen = useMemo(() => scoreObservation(fields, observed), [fields, observed]);
  // The visit suggests its own finding from what was seen; the verifier can overrule it.
  const shownFinding = finding || (predicted !== null && seen.answered ? suggestedFinding(seen, predicted) : "confirmed");

  const save = async () => {
    if (!livelihood) return;
    const found = verificationProblem(
      { visitDate: toDay(date), verifierRole: role, finding: shownFinding, recommendation, answered: seen.answered, minObservations: livelihood.minObservations },
      today(),
    );
    if (found) {
      setProblem(found);
      return;
    }
    setSaving(true);
    const label = livelihood.findings.find((item) => item.value === shownFinding)?.label ?? shownFinding;
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "verification", title: name ? `Home verification: ${name}` : "Home verification", detail: label, formId: null, projectId: projectId ?? null },
      {
        id: entryId.current,
        beneficiaryId,
        visitDate: toDay(date),
        verifierName: verifier.trim() || null,
        verifierRole: role,
        finding: shownFinding,
        recommendation,
        observed,
        notes: notes.trim() || null,
        latitude: position?.lat ?? null,
        longitude: position?.lng ?? null,
      },
    );
    success();
    toast.show({ message: sent ? "Home visit recorded" : "Home visit kept on this phone. Send from Ready to send." });
    router.back();
  };

  if (setup.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={5} />
      </View>
    );
  }
  if (!livelihood) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The verification form" onRetry={setup.refresh} />
      </View>
    );
  }

  const choices = (items: { value: string; label: string }[]) => items.map((item) => ({ label: item.label, value: item.value, parentValue: null }));
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 64, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          {name ? <Text className="text-[15px] text-muted-foreground">For {name}</Text> : null}
          <DateField label="Date of visit" value={date} onChange={setDate} />
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Who made the visit</Text>
            <ChoiceField
              label="Who made the visit"
              multiple={false}
              options={choices(livelihood.verifierRoles)}
              value={role}
              onChange={(value) => {
                setRole(String(value ?? ""));
                setProblem(null);
              }}
            />
            <Input value={verifier} onChangeText={setVerifier} placeholder="Name of the person who visited" autoCapitalize="words" accessibilityLabel="Name of the person who visited" />
          </View>

          <View className="gap-item">
            <View className="gap-inline">
              <Text accessibilityRole="header" className="text-[19px] font-bold">
                What you saw
              </Text>
              <Text className="text-[13px] text-muted-foreground">Record only what you can see or count at the home. At least {livelihood.minObservations} are needed when the home was seen.</Text>
            </View>
            {fields.map((field) => (
              <View key={field.name} className="gap-stack">
                <Text className="text-[15px] font-semibold">{field.label}</Text>
                {field.hint ? <Text className="text-[13px] text-muted-foreground">{field.hint}</Text> : null}
                <ChoiceField
                  label={field.label}
                  multiple={false}
                  options={choices(field.options)}
                  value={observed[field.name] ?? ""}
                  onChange={(value) => {
                    setObserved((previous) => ({ ...previous, [field.name]: String(value ?? "") }));
                    setProblem(null);
                  }}
                />
              </View>
            ))}
          </View>

          <View className="flex-row gap-stack">
            <View className="flex-1 gap-inline rounded-card bg-card p-inset">
              <Text className="text-[13px] text-muted-foreground">Seen at the home</Text>
              <Text className="text-[28px] font-bold leading-[34px]" style={{ fontVariant: ["tabular-nums"] }}>
                {seen.answered ? seen.score : "–"}
              </Text>
              <Text className="text-[13px] text-muted-foreground">{seen.answered} of {fields.length} recorded</Text>
            </View>
            <View className="flex-1 gap-inline rounded-card bg-card p-inset">
              <Text className="text-[13px] text-muted-foreground">Expected from the record</Text>
              <Text className="text-[28px] font-bold leading-[34px]" style={{ fontVariant: ["tabular-nums"] }}>
                {predicted ?? "–"}
              </Text>
              <Text className="text-[13px] text-muted-foreground">out of 100</Text>
            </View>
          </View>

          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">What the visit found</Text>
            {!finding && seen.answered && predicted !== null ? <Text className="text-[13px] text-muted-foreground">Suggested from what you saw. Change it if you judge otherwise.</Text> : null}
            <ChoiceField
              label="What the visit found"
              multiple={false}
              options={choices(livelihood.findings)}
              value={shownFinding}
              onChange={(value) => {
                setFinding(String(value ?? ""));
                setProblem(null);
              }}
            />
            {HOME_FINDINGS.includes(shownFinding) ? null : <Text className="text-[13px] text-muted-foreground">The home was not seen, so nothing above is scored.</Text>}
          </View>
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Recommendation</Text>
            <ChoiceField label="Recommendation" multiple={false} options={choices(livelihood.recommendations)} value={recommendation} onChange={(value) => setRecommendation(String(value ?? ""))} />
          </View>
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Notes</Text>
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Anything else worth keeping" accessibilityLabel="Notes" />
          </View>
          <LocationRow value={position} onChange={setPosition} />
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <Button disabled={saving} onPress={save}>
            {saving ? "Saving…" : "Save home visit"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
