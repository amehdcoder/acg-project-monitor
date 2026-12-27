import * as Crypto from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StepForm } from "@/components/form/StepForm";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getForm } from "@/lib/api.gen";
import { answersToSend } from "@/lib/forms/logic";
import type { Responses } from "@/lib/forms/skipLogic";
import { success } from "@/lib/haptics";
import { capturePosition, type Position } from "@/lib/location";
import { saveAndSend } from "@/lib/outbox";
import { useSaved } from "@/lib/saved";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

function isPosition(value: unknown): value is Position {
  return !!value && typeof value === "object" && typeof (value as Position).lat === "number" && typeof (value as Position).lng === "number";
}

export default function FormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const form = useSaved(id ? `form:${id}` : null, () => getForm({ id }));
  // One id per filled-in copy: sending it again after a lost reply can never create a second submission.
  const entryId = useRef(Crypto.randomUUID());
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<{ sent: boolean; at: Date } | null>(null);

  const submit = async (answers: Responses): Promise<string | null> => {
    if (!form.data) return "The form is not loaded yet.";
    const cleaned = answersToSend(form.data.groups, answers, "id");
    let location: Position | null = Object.values(cleaned).find(isPosition) ?? null;
    if (!location && form.data.requireLocation) {
      const result = await capturePosition();
      if ("problem" in result) return `This form records where it was filled in. ${result.problem}`;
      location = result.position;
    }
    const sent = await saveAndSend({
      id: entryId.current,
      kind: "form",
      title: form.data.name,
      payload: { formId: form.data.id, submissionId: entryId.current, answers: cleaned, location, completedAt: new Date().toISOString() },
    });
    success();
    setDone({ sent, at: new Date() });
    return null;
  };

  const again = () => {
    entryId.current = Crypto.randomUUID();
    setDone(null);
    setRound((n) => n + 1);
  };

  const title = form.data?.name ?? "Form";

  if (done && form.data) {
    return (
      <View className="flex-1 bg-background px-margin" style={{ paddingBottom: insets.bottom + 20 }}>
        <Stack.Screen options={{ title: "" }} />
        <View className="flex-1 items-center justify-center gap-inset">
          <SymbolView {...symbolProps(done.sent ? "checkmark.circle.fill" : "icloud.and.arrow.up")} size={72} tintColor={done.sent ? c.primary : c.accentForeground} />
          <Text accessibilityRole="header" className="text-center text-[28px] font-bold leading-[34px]">
            {done.sent ? "Sent" : "Saved on this phone"}
          </Text>
          <Text className="text-center text-[17px]">{form.data.name}</Text>
          <Text className="text-center text-[15px] text-muted-foreground">
            {done.sent
              ? `Received at ${done.at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`
              : "There is no connection right now. It sends by itself when the phone is back online."}
          </Text>
        </View>
        <View className="gap-item">
          <Button onPress={again}>Fill in another</Button>
          <Button variant="tinted" onPress={() => router.back()}>
            Back to forms
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title }} />
      {form.loading ? (
        <ListSkeleton rows={5} />
      ) : !form.data ? (
        <LoadProblem what="This form" onRetry={form.refresh} />
      ) : !form.data.fillable ? (
        <View className="gap-item px-margin py-pause">
          <Text className="text-[17px]">This form uses a layout that is not in the mobile app yet.</Text>
          <Text className="text-[15px] text-muted-foreground">Open Amehnities in your browser to fill it in.</Text>
        </View>
      ) : (
        <StepForm key={round} groups={form.data.groups} keyBy="id" draftKey={`form:${form.data.id}`} submitLabel="Send" onSubmit={submit} />
      )}
    </View>
  );
}
