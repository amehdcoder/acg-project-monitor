import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FieldCard } from "@/components/field-card";
import { ChoiceField } from "@/components/form/ChoiceField";
import { DateField, Toggle } from "@/components/native";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getCddSetup } from "@/lib/api.gen";
import { today } from "@/lib/dates";
import { NOT_KEPT, saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import { usePlaces } from "@/lib/places";
import { placeChoices, type PlaceLevel } from "@/lib/places-core";
import { cddProblem, facilityPlaces } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const choices = (values: readonly string[]) => values.map((value) => ({ label: value, value, parentValue: null }));

/** Registers a community-directed distributor under a health facility, with the questions the web form asks. */
export default function CddNewScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const places = usePlaces();
  const setup = useSaved(projectId ? `cdd-setup:${projectId}` : null, () => getCddSetup({ projectId }));
  // One id per CDD: sending it again after a lost reply can never register them twice.
  const entryId = useRef(Crypto.randomUUID());

  const [facilityId, setFacilityId] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [sex, setSex] = useState("");
  const [phone, setPhone] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [place, setPlace] = useState({ state: "", lga: "", ward: "" });
  const [community, setCommunity] = useState("");
  const [training, setTraining] = useState("trained");
  const [trainedOn, setTrainedOn] = useState<Date | null>(null);
  const [notes, setNotes] = useState("");
  const [active, setActive] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const facilities = setup.data?.facilities ?? [];
  const only = facilities.length === 1 ? facilities[0] : undefined;
  // With one facility there is nothing to choose: its place fills the blank levels as if it had been picked.
  useEffect(() => {
    if (only) setPlace((current) => facilityPlaces(only, current));
  }, [only]);

  if (setup.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={5} />
      </View>
    );
  }
  if (!setup.data) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The CDD registration form" onRetry={() => void setup.refresh()} />
      </View>
    );
  }

  const facility = facilities.find((item) => item.id === (facilityId || only?.id)) ?? null;
  const from = [facility?.state, facility?.lga, facility?.ward].filter(Boolean).join(" · ");
  const trainedDay = trainedOn ? toDay(trainedOn) : null;

  const placeField = (level: PlaceLevel, label: string) => {
    const { options, waiting } = placeChoices(places, level, place.state, place.lga);
    const set = (value: string) =>
      setPlace((current) => (level === "state" ? { state: value, lga: "", ward: "" } : level === "lga" ? { ...current, lga: value, ward: "" } : { ...current, ward: value }));
    return (
      <FieldCard label={label}>
        {options.length > 0 || waiting ? (
          <ChoiceField dropdown label={label} multiple={false} options={options} value={place[level]} onChange={(value) => set(String(value ?? ""))} emptyText={`Choose the ${level === "ward" ? "LGA" : "State"} first.`} />
        ) : (
          <Input value={place[level]} onChangeText={set} placeholder="Type the name" autoCorrect={false} accessibilityLabel={label} />
        )}
      </FieldCard>
    );
  };

  const save = async () => {
    const found = cddProblem({ facilityId: facility?.id ?? "", fullName, phone, trainingStatus: training, trainedOn: trainedDay }, today());
    if (found || !facility) {
      setProblem(found ?? "Choose the health facility the CDD works under.");
      return;
    }
    setSaving(true);
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "cdd", title: fullName.trim(), detail: facility.name, formId: null, projectId: projectId ?? null },
      {
        id: entryId.current,
        projectId,
        facilityId: facility.id,
        fullName: fullName.trim(),
        cddCode: code.trim() || null,
        sex: sex || null,
        phone: phone.trim() || null,
        supervisorName: supervisor.trim() || null,
        state: place.state.trim() || null,
        lga: place.lga.trim() || null,
        ward: place.ward.trim() || null,
        community: community.trim() || null,
        trainingStatus: training,
        trainedOn: trainedDay,
        notes: notes.trim() || null,
        isActive: active,
      },
    );
    if (sent === null) {
      setSaving(false);
      setProblem(NOT_KEPT);
      return;
    }
    success();
    toast.show({ message: sent ? "CDD registered" : "CDD kept on this phone. Send from Ready to send." });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 48, gap: 24, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          <Text className="text-[15px] text-muted-foreground">Register a CDD for MMDP case search. Potential cases they find are then recorded against them.</Text>
          <FieldCard label="Health facility" required>
            <ChoiceField
              label="Health facility"
              multiple={false}
              options={facilities.map((item) => ({ label: item.name, value: item.id, parentValue: null }))}
              value={facility?.id ?? ""}
              onChange={(value) => {
                const id = String(value ?? "");
                setFacilityId(id);
                setPlace((current) => facilityPlaces(facilities.find((item) => item.id === id), current));
                setProblem(null);
              }}
            />
          </FieldCard>
          <FieldCard label="Full name" required>
            <Input value={fullName} onChangeText={(text) => { setFullName(text); setProblem(null); }} placeholder="The CDD's full name" autoCapitalize="words" accessibilityLabel="Full name" />
          </FieldCard>
          <FieldCard label="CDD code">
            <Input value={code} onChangeText={setCode} placeholder="e.g. CDD-014" autoCapitalize="characters" autoCorrect={false} accessibilityLabel="CDD code" />
          </FieldCard>
          <FieldCard label="Sex">
            <ChoiceField label="Sex" multiple={false} options={choices(setup.data.sexes)} value={sex} onChange={(value) => setSex(String(value ?? ""))} />
          </FieldCard>
          <FieldCard label="Phone">
            <Input value={phone} onChangeText={(text) => { setPhone(text); setProblem(null); }} keyboardType="phone-pad" placeholder="Phone number" accessibilityLabel="Phone" />
          </FieldCard>
          <FieldCard label="Supervisor">
            <Input value={supervisor} onChangeText={setSupervisor} placeholder="Supervisor's name" autoCapitalize="words" accessibilityLabel="Supervisor" />
          </FieldCard>

          {placeField("state", "State")}
          {placeField("lga", "LGA")}
          {placeField("ward", "Ward")}
          <FieldCard label="Community">
            <Input value={community} onChangeText={setCommunity} placeholder="Community or village" autoCapitalize="words" accessibilityLabel="Community" />
          </FieldCard>
          {from ? <Text className="text-[13px] text-muted-foreground">Filled from the facility ({from}). Change any level if the CDD works elsewhere.</Text> : null}

          <FieldCard label="Training status" required>
            <ChoiceField
              label="Training status"
              multiple={false}
              options={setup.data.trainingStatuses.map((item) => ({ label: item.label, value: item.value, parentValue: null }))}
              value={training}
              onChange={(value) => {
                if (value) setTraining(String(value));
                setProblem(null);
              }}
            />
          </FieldCard>
          <FieldCard label="Date trained">
            {trainedOn ? (
              <View className="gap-stack">
                <DateField label="Date trained" value={trainedOn} onChange={(next) => { setTrainedOn(next); setProblem(null); }} />
                <View className="flex-row">
                  <Button variant="ghost" onPress={() => { setTrainedOn(null); setProblem(null); }}>
                    Clear date
                  </Button>
                </View>
              </View>
            ) : (
              <View className="flex-row">
                <Button variant="tinted" onPress={() => setTrainedOn(new Date())}>
                  Choose a date
                </Button>
              </View>
            )}
          </FieldCard>
          <FieldCard label="Notes">
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Anything else about this CDD" accessibilityLabel="Notes" />
          </FieldCard>
          <View className="rounded-control border border-border bg-card p-inset">
            <Toggle label="Active for case search" detail="Switch off for a CDD who no longer searches for cases" value={active} onChange={setActive} />
          </View>
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <Button disabled={saving} onPress={save}>
            {saving ? "Saving…" : "Save CDD"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
