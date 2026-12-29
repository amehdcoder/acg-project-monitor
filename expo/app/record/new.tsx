import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef } from "react";
import { View } from "react-native";

import { StepForm } from "@/components/form/StepForm";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getRecordsSetup } from "@/lib/api.gen";
import { answersToSend, type FormGroup } from "@/lib/forms/logic";
import { isLocalPhoto } from "@/lib/photos-core";
import { withEssentials } from "@/lib/records-core";
import type { Responses } from "@/lib/forms/skipLogic";
import { success } from "@/lib/haptics";
import { NOT_KEPT, saveAndSendNow } from "@/lib/entries";
import { useSaved } from "@/lib/saved";

/** The answer key of the facility question this screen adds; it is sent beside the answers, never inside them. */
const FACILITY = "__facility";
/** The answer key of the patient photograph this screen adds; the picture is stored apart and named in the record. */
const PHOTO = "__photo";

type Question = FormGroup["questions"][number];
const added = (question: Pick<Question, "id" | "type" | "label" | "hint" | "required" | "options">): Question => ({
  ...question,
  name: question.id,
  relevant: null,
  cascadeParentId: null,
  min: null,
  max: null,
  step: null,
  unit: null,
  wholeNumber: false,
  calculation: null,
  defaultToday: false,
});

export default function RegisterScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const toast = useToast();
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId }));
  // One id per registration: sending it again after a lost reply can never register the person twice.
  const entryId = useRef(Crypto.randomUUID());

  // Where the person is registered: asked when there is a choice, and required of facility staff, who may only
  // register people at a facility they manage.
  const places = setup.data?.registration ?? null;
  const onlyFacility = places?.facilityRequired && places.facilities.length === 1 ? (places.facilities[0]?.id ?? null) : null;
  const groups: FormGroup[] = useMemo(() => {
    const sections: FormGroup[] = (setup.data?.sections ?? []).map((section) => ({ id: section.id, label: section.label, relevant: null, questions: withEssentials(section.questions) }));
    const first = sections[0];
    if (!first) return sections;
    // As on the web form, the patient photograph comes first; it is never required.
    const extra: Question[] = [
      added({ id: PHOTO, type: "photo", label: "Patient photograph", hint: "Helps field teams recognise the beneficiary at follow-up visits.", required: false, options: [] }),
    ];
    if (places && places.facilities.length > 0 && !onlyFacility) {
      extra.push(
        added({
          id: FACILITY,
          type: "select_one",
          label: "Health facility",
          hint: places.facilityRequired ? "The facility this person is registered at" : "Leave empty when the person is not registered at a facility",
          required: places.facilityRequired,
          options: places.facilities.map((item) => ({ label: item.name, value: item.id, parentValue: null })),
        }),
      );
    }
    return [{ ...first, questions: [...extra, ...first.questions] }, ...sections.slice(1)];
  }, [setup.data, places, onlyFacility]);

  const submit = async (answers: Responses): Promise<string | null> => {
    const cleaned = answersToSend(groups, answers, "name");
    const photo = isLocalPhoto(cleaned[PHOTO]) ? cleaned[PHOTO] : null;
    delete cleaned[PHOTO];
    const name = typeof cleaned["full_name"] === "string" ? cleaned["full_name"].trim() : "";
    if (!name) return "Enter the person's full name before saving.";
    // The register stores a captured position as "latitude, longitude" text, as the web app does.
    for (const [key, value] of Object.entries(cleaned)) {
      if (value && typeof value === "object" && !Array.isArray(value) && "lat" in value && "lng" in value) {
        cleaned[key] = `${(value as { lat: number }).lat.toFixed(6)}, ${(value as { lng: number }).lng.toFixed(6)}`;
      }
    }
    const chosen = typeof cleaned[FACILITY] === "string" && cleaned[FACILITY] ? cleaned[FACILITY] : onlyFacility;
    delete cleaned[FACILITY];
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "beneficiary", title: name, detail: null, formId: null },
      { projectId, id: entryId.current, answers: cleaned, ...(chosen ? { facilityId: chosen } : {}) },
      photo ? [photo] : [],
    );
    if (sent === null) return NOT_KEPT;
    success();
    toast.show({ message: sent ? `${name} registered` : `${name} kept on this phone. Send from Ready to send.` });
    router.back();
    return null;
  };

  return (
    <View className="flex-1 bg-background">
      {setup.loading ? (
        <ListSkeleton rows={5} />
      ) : !setup.data ? (
        <LoadProblem what="The registration form" onRetry={setup.refresh} />
      ) : groups.length === 0 ? (
        <Text className="px-margin py-pause text-[17px]">This project's registration form has no questions yet. An administrator sets them up in Amehnities on the web.</Text>
      ) : (
        <StepForm groups={groups} keyBy="name" draftKey={`register:${projectId}`} submitLabel="Register" onSubmit={submit} />
      )}
    </View>
  );
}
