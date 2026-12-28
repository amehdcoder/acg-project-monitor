import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { LocationRow } from "@/components/location-row";
import { DateField } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { today } from "@/lib/dates";
import { saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import { useHome } from "@/lib/home";
import type { Position } from "@/lib/location";
import { followUpProblem, VISIT_OUTCOMES, VISITOR_ROLES } from "@/lib/records-core";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const inTwoWeeks = () => new Date(Date.now() + 14 * 86_400_000);

/** Documents one follow-up visit: who went, what happened and when the person is expected next. */
export default function FollowUpScreen() {
  const { beneficiaryId, projectId, name } = useLocalSearchParams<{ beneficiaryId: string; projectId: string; name: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const home = useHome();
  // One id per follow-up: sending it again after a lost reply can never document it twice.
  const entryId = useRef(Crypto.randomUUID());

  const [date, setDate] = useState(() => new Date());
  const [role, setRole] = useState("");
  const [visitor, setVisitor] = useState(home.data?.user.name ?? "");
  const [outcome, setOutcome] = useState("");
  const [rebook, setRebook] = useState(false);
  const [next, setNext] = useState(inTwoWeeks);
  const [action, setAction] = useState("");
  const [notes, setNotes] = useState("");
  const [position, setPosition] = useState<Position | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const chosen = VISIT_OUTCOMES.find((item) => item.value === outcome) ?? null;

  const save = async () => {
    const nextAppointment = rebook ? toDay(next) : null;
    const found = followUpProblem({ visitedOn: toDay(date), outcome, visitorRole: role, nextAppointment }, today());
    if (found || !chosen) {
      setProblem(found ?? "Choose what happened on the visit.");
      return;
    }
    setSaving(true);
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "followup", title: name ? `Follow-up: ${name}` : "Follow-up", detail: chosen.label, formId: null, projectId: projectId ?? null },
      {
        id: entryId.current,
        beneficiaryId,
        visitedOn: toDay(date),
        visitorRole: role,
        visitorName: visitor.trim() || null,
        foundAtHome: chosen.found,
        outcome,
        nextAppointmentDate: nextAppointment,
        actionTaken: action.trim() || null,
        notes: notes.trim() || null,
        latitude: position?.lat ?? null,
        longitude: position?.lng ?? null,
      },
    );
    success();
    toast.show({ message: sent ? "Follow-up documented" : "Follow-up kept on this phone. Send from Ready to send." });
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
          <DateField label="Date of visit" value={date} onChange={setDate} />
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Who made the visit</Text>
            <ChoiceField
              label="Who made the visit"
              multiple={false}
              options={VISITOR_ROLES.map((item) => ({ label: item.label, value: item.value, parentValue: null }))}
              value={role}
              onChange={(value) => {
                setRole(String(value ?? ""));
                setProblem(null);
              }}
            />
            <Input value={visitor} onChangeText={setVisitor} placeholder="Name of the person who visited" autoCapitalize="words" accessibilityLabel="Name of the person who visited" />
          </View>
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">What happened</Text>
            <ChoiceField
              label="What happened"
              multiple={false}
              options={VISIT_OUTCOMES.map((item) => ({ label: item.label, value: item.value, parentValue: null }))}
              value={outcome}
              onChange={(value) => {
                const picked = String(value ?? "");
                setOutcome(picked);
                // An outcome that re-books a visit starts with a date two weeks on; the others start with none.
                setRebook(VISIT_OUTCOMES.find((item) => item.value === picked)?.rebook ?? false);
                setProblem(null);
              }}
            />
          </View>
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Next appointment</Text>
            <ChoiceField
              label="Next appointment"
              multiple={false}
              options={[
                { label: "Set a date", value: "yes", parentValue: null },
                { label: "No date", value: "no", parentValue: null },
              ]}
              value={rebook ? "yes" : "no"}
              onChange={(value) => setRebook(value === "yes")}
            />
            {rebook ? <DateField label="Next appointment date" value={next} onChange={setNext} /> : null}
          </View>
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Action taken</Text>
            <Input value={action} onChangeText={setAction} multiline placeholder="What was done or agreed" accessibilityLabel="Action taken" />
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
            {saving ? "Saving…" : "Save follow-up"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
