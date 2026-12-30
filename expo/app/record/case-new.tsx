import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { LocationRow } from "@/components/location-row";
import { PhotoField } from "@/components/photo-field";
import { FieldCard } from "@/components/field-card";
import { DateField } from "@/components/native";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getCaseSearch } from "@/lib/api.gen";
import { today } from "@/lib/dates";
import { NOT_KEPT, saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import type { Position } from "@/lib/location";
import type { LocalPhoto } from "@/lib/photos-core";
import { caseProblem, locationProblem } from "@/lib/records-core";
import { useSaved } from "@/lib/saved";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const choices = (values: readonly string[]) => values.map((value) => ({ label: value, value, parentValue: null }));
const number = (text: string): number | null => {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : null;
};

/** Documents one potential case found during case search, under the facility and the CDD who found it. */
export default function CaseNewScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const search = useSaved(projectId ? `casesearch:${projectId}` : null, () => getCaseSearch({ projectId }));
  // One id per case: sending it again after a lost reply can never document it twice.
  const entryId = useRef(Crypto.randomUUID());

  const [facilityId, setFacilityId] = useState("");
  const [cddId, setCddId] = useState("");
  const [fullName, setFullName] = useState("");
  const [sex, setSex] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [community, setCommunity] = useState("");
  const [address, setAddress] = useState("");
  const [condition, setCondition] = useState("");
  const [side, setSide] = useState("");
  const [years, setYears] = useState("");
  const [attacks, setAttacks] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [notes, setNotes] = useState("");
  const [position, setPosition] = useState<Position | null>(null);
  // As on the web form: the affected area, then one optional second view.
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [secondPhoto, setSecondPhoto] = useState<LocalPhoto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (search.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={5} />
      </View>
    );
  }
  if (!search.data) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The case search form" onRetry={() => void search.refresh()} />
      </View>
    );
  }

  const facilities = search.data.facilities;
  // With one facility there is nothing to choose.
  const facility = facilityId || (facilities.length === 1 ? (facilities[0]?.id ?? "") : "");
  const cdds = search.data.cdds.filter((cdd) => cdd.facilityId === facility);

  const save = async () => {
    const found = caseProblem({ facilityId: facility, fullName, sex, condition, age, community, searchDate: toDay(date) }, today()) ?? locationProblem(position);
    if (found) {
      setProblem(found);
      return;
    }
    setSaving(true);
    const label = search.data?.conditions.find((item) => item.value === condition)?.label ?? condition;
    const attacksNumber = number(attacks);
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "casesearch", title: fullName.trim(), detail: label, formId: null },
      {
        id: entryId.current,
        projectId,
        facilityId: facility,
        cddId: cddId || null,
        fullName: fullName.trim(),
        sex: sex || null,
        age: age.trim() ? Number(age) : null,
        phone: phone.trim() || null,
        community: community.trim() || null,
        address: address.trim() || null,
        condition,
        affectedSide: side || null,
        durationYears: number(years),
        acuteAttacksLastYear: attacksNumber === null ? null : Math.round(attacksNumber),
        searchDate: toDay(date),
        notes: notes.trim() || null,
        latitude: position?.lat ?? null,
        longitude: position?.lng ?? null,
      },
      [photo, secondPhoto].filter((item): item is LocalPhoto => item !== null),
    );
    if (sent === null) {
      setSaving(false);
      setProblem(NOT_KEPT);
      return;
    }
    success();
    toast.show({ message: sent ? "Case documented" : "Case kept on this phone. Send from Ready to send." });
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 48, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          <FieldCard label="Health facility" required>
            <ChoiceField
              label="Health facility"
              multiple={false}
              options={facilities.map((item) => ({ label: item.name, value: item.id, parentValue: null }))}
              value={facility}
              onChange={(value) => {
                setFacilityId(String(value ?? ""));
                setCddId("");
                setProblem(null);
              }}
            />
          </FieldCard>
          {cdds.length > 0 ? (
            <FieldCard label="Found by (CDD)">
              <ChoiceField label="Found by (CDD)" multiple={false} options={cdds.map((cdd) => ({ label: cdd.name, value: cdd.id, parentValue: null }))} value={cddId} onChange={(value) => setCddId(String(value ?? ""))} />
            </FieldCard>
          ) : null}
          <DateField label="Date found" value={date} onChange={setDate} />
          <FieldCard label="Full name" required>
            <Input value={fullName} onChangeText={(text) => { setFullName(text); setProblem(null); }} placeholder="The person's full name" autoCapitalize="words" accessibilityLabel="Full name" />
          </FieldCard>
          <FieldCard label="Sex" required>
            <ChoiceField label="Sex" multiple={false} options={choices(["Female", "Male"])} value={sex} onChange={(value) => { setSex(String(value ?? "")); setProblem(null); }} />
          </FieldCard>
          <FieldCard label="Age in years" required>
            <Input value={age} onChangeText={(text) => { setAge(text); setProblem(null); }} keyboardType="number-pad" placeholder="Age" accessibilityLabel="Age in years" />
          </FieldCard>
          <FieldCard label="Condition found" required>
            <ChoiceField
              label="Condition found"
              multiple={false}
              options={search.data.conditions.map((item) => ({ label: item.label, value: item.value, parentValue: null }))}
              value={condition}
              onChange={(value) => {
                setCondition(String(value ?? ""));
                setProblem(null);
              }}
            />
          </FieldCard>
          <FieldCard label="Affected part">
            <ChoiceField label="Affected part" multiple={false} options={choices(search.data.affectedSides)} value={side} onChange={(value) => setSide(String(value ?? ""))} />
          </FieldCard>
          <FieldCard label="How many years with the condition">
            <Input value={years} onChangeText={setYears} keyboardType="decimal-pad" placeholder="Years" accessibilityLabel="How many years with the condition" />
          </FieldCard>
          <FieldCard label="Acute attacks in the last year">
            <Input value={attacks} onChangeText={setAttacks} keyboardType="number-pad" placeholder="Number of attacks" accessibilityLabel="Acute attacks in the last year" />
          </FieldCard>
          <FieldCard label="Picture of the affected area" hint="Whole affected limb or swelling, plain background, ruler beside it if possible.">
            <PhotoField label="Picture of the affected area" value={photo} onChange={setPhoto} />
          </FieldCard>
          {photo || secondPhoto ? (
            <FieldCard label="Second picture (optional)" hint="Other side, or a closer view of the skin changes.">
              <PhotoField label="Second picture" value={secondPhoto} onChange={setSecondPhoto} />
            </FieldCard>
          ) : null}
          <FieldCard label="Phone number">
            <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone number" accessibilityLabel="Phone number" />
          </FieldCard>
          <FieldCard label="Community" required>
            <Input value={community} onChangeText={(text) => { setCommunity(text); setProblem(null); }} placeholder="Community or village" autoCapitalize="words" accessibilityLabel="Community" />
          </FieldCard>
          <FieldCard label="Address or landmark">
            <Input value={address} onChangeText={setAddress} multiline placeholder="How to find the person again" accessibilityLabel="Address or landmark" />
          </FieldCard>
          <FieldCard label="Notes">
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Anything the clinician should know" accessibilityLabel="Notes" />
          </FieldCard>
          <LocationRow value={position} onChange={(next) => { setPosition(next); setProblem(null); }} />
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <Button disabled={saving} onPress={save}>
            {saving ? "Saving…" : "Save case"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
