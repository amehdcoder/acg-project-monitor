import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getLivelihoodPathway, getRecordsSetup } from "@/lib/api.gen";
import { NOT_KEPT, saveAndSendNow } from "@/lib/entries";
import { success } from "@/lib/haptics";
import { answeredFields } from "@/lib/livelihood-core";
import { usePlaces } from "@/lib/places";
import { placeChoices, type PlaceLevel } from "@/lib/places-core";
import { useSaved } from "@/lib/saved";
import { readJson, removeKeys, writeJson } from "@/lib/storage";

const RESIDENCE: { name: string; label: string; level: PlaceLevel | null }[] = [
  { name: "res_state", label: "State", level: "state" },
  { name: "res_lga", label: "LGA", level: "lga" },
  { name: "res_ward", label: "Ward", level: "ward" },
  { name: "res_community", label: "Community or village", level: null },
];

/** The livelihood vulnerability assessment: the web app's questionnaire, scored when it reaches the server. */
export default function LivelihoodAssessmentScreen() {
  const { beneficiaryId, projectId, name } = useLocalSearchParams<{ beneficiaryId: string; projectId: string; name: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId }));
  const pathway = useSaved(beneficiaryId ? `pathway:${beneficiaryId}` : null, () => getLivelihoodPathway({ id: beneficiaryId }));
  // One id per assessment: sending it again after a lost reply can never save it twice.
  const entryId = useRef(Crypto.randomUUID());
  const draftKey = `draft:assessment:${beneficiaryId}`;

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [started, setStarted] = useState(false);
  const [saving, setSaving] = useState(false);

  // Start from answers left unfinished on this phone, else from the last assessment and where the person was registered.
  useEffect(() => {
    if (started || pathway.loading) return;
    let live = true;
    void readJson<Record<string, string>>(draftKey).then((draft) => {
      if (!live) return;
      const person = pathway.data;
      setAnswers(
        draft ?? {
          res_state: person?.residence.state ?? "",
          res_lga: person?.residence.lga ?? "",
          res_ward: person?.residence.ward ?? "",
          res_community: person?.residence.community ?? "",
          ...(person?.assessment?.answers ?? {}),
        },
      );
      setStarted(true);
    });
    return () => {
      live = false;
    };
  }, [started, pathway.loading, pathway.data, draftKey]);

  const places = usePlaces();
  // A new State empties the LGA and the Ward chosen under the old one; a new LGA empties the Ward.
  const setPlace = (field: string, value: string) => {
    setAnswers((previous) => {
      if (previous[field] === value) return previous;
      const next = { ...previous, [field]: value };
      if (field === "res_state") next["res_lga"] = "";
      if (field === "res_state" || field === "res_lga") next["res_ward"] = "";
      void writeJson(draftKey, next);
      return next;
    });
  };
  const set = (field: string, value: string) => {
    setAnswers((previous) => {
      const next = { ...previous, [field]: value };
      // Kept as it is typed, so a closed app or a flat battery loses nothing.
      void writeJson(draftKey, next);
      return next;
    });
  };

  const sections = setup.data?.livelihood?.sections ?? [];
  const progress = useMemo(() => answeredFields(sections, answers), [sections, answers]);

  const save = async () => {
    setSaving(true);
    const kept = Object.fromEntries(Object.entries(answers).filter(([, value]) => value.trim() !== ""));
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "assessment", title: name ? `Livelihood assessment: ${name}` : "Livelihood assessment", detail: `${progress.answered} of ${progress.total} questions answered`, formId: null, projectId: projectId ?? null },
      { id: entryId.current, beneficiaryId, answers: kept },
    );
    if (sent === null) {
      setSaving(false);
      toast.show({ message: NOT_KEPT });
      return;
    }
    await removeKeys([`${draftKey}`]);
    success();
    toast.show({ message: sent ? "Assessment saved and scored" : "Assessment kept on this phone. It is scored when you send it." });
    router.back();
  };

  if (setup.loading || !started) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={5} />
      </View>
    );
  }
  if (!sections.length) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The assessment form" onRetry={setup.refresh} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 64, gap: 36, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          <View className="gap-stack">
            {name ? <Text className="text-[15px] text-muted-foreground">For {name}</Text> : null}
            <Text className="text-[15px]">Answer what the household can tell you. The score also uses what is already on the person's record, and is worked out when the assessment is saved.</Text>
          </View>

          <View className="gap-item">
            <View className="gap-inline">
              <Text accessibilityRole="header" className="text-[19px] font-bold">
                Where the person lives now
              </Text>
              <Text className="text-[13px] text-muted-foreground">Used to match people to opportunities running in their area and to judge travel.</Text>
            </View>
            {RESIDENCE.map((field) => {
              // State, LGA and Ward are drop-down lists, each narrowed by the one above; a place the registry does
              // not know, or a phone that has not saved the registry yet, is typed instead.
              const place = field.level ? placeChoices(places, field.level, answers["res_state"], answers["res_lga"]) : null;
              const listed = place !== null && (place.options.length > 0 || place.waiting);
              return (
                <View key={field.name} className="gap-stack">
                  <Text className="text-[15px] font-semibold">{field.label}</Text>
                  {listed ? (
                    <ChoiceField
                      dropdown
                      label={field.label}
                      multiple={false}
                      options={place.options}
                      value={answers[field.name] ?? ""}
                      emptyText={`Choose the ${field.level === "ward" ? "LGA" : "State"} first.`}
                      onChange={(value) => setPlace(field.name, String(value ?? ""))}
                    />
                  ) : (
                    <Input value={answers[field.name] ?? ""} onChangeText={(value) => (field.level ? setPlace(field.name, value) : set(field.name, value))} autoCapitalize="words" accessibilityLabel={field.label} />
                  )}
                </View>
              );
            })}
          </View>

          {sections.map((section) => (
            <View key={section.title} className="gap-item">
              <View className="gap-inline">
                <Text accessibilityRole="header" className="text-[19px] font-bold">
                  {section.title}
                </Text>
                <Text className="text-[13px] text-muted-foreground">{section.intro}</Text>
              </View>
              {section.fields.map((field) => (
                <View key={field.name} className="gap-stack">
                  <Text className="text-[15px] font-semibold">{field.label}</Text>
                  {field.hint ? <Text className="text-[13px] text-muted-foreground">{field.hint}</Text> : null}
                  {field.type === "select" ? (
                    <ChoiceField
                      label={field.label}
                      multiple={false}
                      options={field.options.map((option) => ({ label: option.label, value: option.value, parentValue: null }))}
                      value={answers[field.name] ?? ""}
                      onChange={(value) => set(field.name, String(value ?? ""))}
                    />
                  ) : (
                    <Input
                      value={answers[field.name] ?? ""}
                      onChangeText={(value) => set(field.name, field.type === "number" ? value.replace(/[^0-9.]/g, "") : value)}
                      keyboardType={field.type === "number" ? "numeric" : "default"}
                      multiline={field.type === "text"}
                      accessibilityLabel={field.label}
                    />
                  )}
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          <Text className="text-[13px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {progress.answered} of {progress.total} questions answered. Unanswered sections keep the household at Mapped.
          </Text>
          <Button disabled={saving} onPress={save}>
            {saving ? "Saving…" : "Save assessment"}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
