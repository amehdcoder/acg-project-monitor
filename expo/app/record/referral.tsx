import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { FieldCard } from "@/components/field-card";
import { DateField } from "@/components/native";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getBeneficiary, getRecordsSetup } from "@/lib/api.gen";
import { today } from "@/lib/dates";
import { NOT_KEPT, saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import { referralProblem } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** Refers one person to another registered facility of the project. */
export default function ReferralScreen() {
  const { beneficiaryId, projectId, name } = useLocalSearchParams<{ beneficiaryId: string; projectId: string; name: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId }));
  // The person's own facility is left out of the choices when it is known.
  const record = useSaved(beneficiaryId ? `record:${beneficiaryId}` : null, () => getBeneficiary({ id: beneficiaryId }));
  // One id per referral: sending it again after a lost reply can never refer the person twice.
  const entryId = useRef(Crypto.randomUUID());

  const [facilityId, setFacilityId] = useState("");
  const [urgency, setUrgency] = useState("routine");
  const [reason, setReason] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [component, setComponent] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [notes, setNotes] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (setup.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={5} />
      </View>
    );
  }
  const referral = setup.data?.referral;
  if (!setup.data) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The referral form" onRetry={() => void setup.refresh()} />
      </View>
    );
  }
  if (!referral) {
    return (
      <View className="flex-1 bg-background px-margin pt-inset">
        <Text className="text-[17px]">Your account is not set up to make referrals on this project. An administrator can change that in Amehnities on the web.</Text>
      </View>
    );
  }

  const home = record.data?.facilityId ?? null;
  const facilities = referral.facilities.filter((facility) => facility.id !== home);
  const chosenReason = reason ?? referral.reasons[0] ?? "";

  const save = async () => {
    const found = referralProblem({ toFacilityId: facilityId, urgency, referralDate: toDay(date), area: component, areaRequired: referral.areaRequired, clinicalSummary: summary }, today());
    const facility = facilities.find((item) => item.id === facilityId);
    if (found || !facility) {
      setProblem(found ?? "Choose the facility the person is referred to.");
      return;
    }
    setSaving(true);
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "referral", title: name ? `Referral: ${name}` : "Referral", detail: facility.name, formId: null, projectId: projectId ?? null },
      {
        id: entryId.current,
        beneficiaryId,
        toFacilityId: facility.id,
        urgency,
        reason: chosenReason || null,
        clinicalSummary: summary.trim() || null,
        componentKey: component || null,
        referralDate: toDay(date),
        notes: notes.trim() || null,
      },
    );
    if (sent === null) {
      setSaving(false);
      setProblem(NOT_KEPT);
      return;
    }
    success();
    toast.show({ message: sent ? "Referral made" : "Referral kept on this phone. Send from Ready to send." });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 48, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          {name ? <Text className="text-[15px] text-muted-foreground">For {name}</Text> : null}
          <FieldCard label="Referred to" required>
            {facilities.length ? (
              <ChoiceField
                label="Referred to"
                multiple={false}
                options={facilities.map((item) => ({ label: item.detail ? `${item.name} — ${item.detail}` : item.name, value: item.id, parentValue: null }))}
                value={facilityId}
                onChange={(value) => {
                  setFacilityId(String(value ?? ""));
                  setProblem(null);
                }}
              />
            ) : (
              <Text className="text-[15px] text-muted-foreground">No other facility is registered on this project yet. An administrator can add facilities in Amehnities on the web.</Text>
            )}
            <Text className="text-[13px] text-muted-foreground">Focal persons at the receiving facility will see this person's complete record and history.</Text>
          </FieldCard>
          <FieldCard label="Urgency" required>
            <ChoiceField
              label="Urgency"
              multiple={false}
              options={referral.urgencies.map((item) => ({ label: item.label, value: item.value, parentValue: null }))}
              value={urgency}
              onChange={(value) => {
                setUrgency(String(value ?? ""));
                setProblem(null);
              }}
            />
          </FieldCard>
          {referral.reasons.length ? (
            <FieldCard label="Reason" required>
              <ChoiceField
                label="Reason"
                multiple={false}
                options={referral.reasons.map((item) => ({ label: item, value: item, parentValue: null }))}
                value={chosenReason}
                onChange={(value) => setReason(String(value ?? ""))}
              />
            </FieldCard>
          ) : null}
          <FieldCard label="Clinical summary" required>
            <Input value={summary} onChangeText={(text) => { setSummary(text); setProblem(null); }} multiline placeholder="Presenting problem, medication, what the receiving facility should do" accessibilityLabel="Clinical summary" />
          </FieldCard>
          {referral.areas.length || referral.areaRequired ? (
            <FieldCard label="Programme area" required={referral.areaRequired}>
              {referral.areas.length ? (
                <ChoiceField
                  label="Programme area"
                  multiple={false}
                  options={referral.areas.map((item) => ({ label: item.label, value: item.key, parentValue: null }))}
                  value={component}
                  onChange={(value) => {
                    setComponent(String(value ?? ""));
                    setProblem(null);
                  }}
                />
              ) : (
                <Text className="text-[15px] text-muted-foreground">This project has no programme area your facility account can refer under. An administrator can change that in Amehnities on the web.</Text>
              )}
            </FieldCard>
          ) : null}
          <DateField label="Date of referral" value={date} onChange={setDate} />
          <FieldCard label="Notes">
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Anything else worth keeping" accessibilityLabel="Notes" />
          </FieldCard>
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <Button disabled={saving || facilities.length === 0 || (referral.areaRequired && referral.areas.length === 0)} onPress={save}>
            {saving ? "Saving…" : "Save referral"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
