import * as Crypto from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceField } from "@/components/form/ChoiceField";
import { QuestionField } from "@/components/form/QuestionField";
import { DateField } from "@/components/native";
import { ScreenerForm } from "@/components/screener-form";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getRecordsSetup } from "@/lib/api.gen";
import { answerKey, answersToSend, problemsIn, referenceMap, visibleQuestions, type FormGroup } from "@/lib/forms/logic";
import type { Responses } from "@/lib/forms/skipLogic";
import { success } from "@/lib/haptics";
import { saveAndSendNow } from "@/lib/entries";
import { screenerForService, SCREENERS, type ScreenerCode } from "@/lib/screeners";
import { useSaved } from "@/lib/saved";

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

export default function ServiceScreen() {
  // `componentKey` and `serviceName` arrive when the person came for one service, such as a pathway stage.
  const { beneficiaryId, projectId, name, componentKey: givenComponent, serviceName: givenService } = useLocalSearchParams<{
    beneficiaryId: string;
    projectId: string;
    name: string;
    componentKey?: string;
    serviceName?: string;
  }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const setup = useSaved(projectId ? `setup:${projectId}` : null, () => getRecordsSetup({ projectId }));
  // One id per service: sending it again after a lost reply can never record it twice.
  const entryId = useRef(Crypto.randomUUID());

  const [componentKey, setComponentKey] = useState(givenComponent ?? "");
  const [serviceName, setServiceName] = useState(givenService ?? "");
  // GAD-7 and PHQ-9 open as their own form, as on the web.
  const [screening, setScreening] = useState<ScreenerCode | null>(() => screenerForService(givenService));
  const [date, setDate] = useState(() => new Date());
  const [status, setStatus] = useState("");
  const [result, setResult] = useState("");
  const [answers, setAnswers] = useState<Responses>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  const [saving, setSaving] = useState(false);

  const components = setup.data?.components ?? [];
  const component = components.find((c) => c.key === componentKey) ?? null;
  const statuses = setup.data?.serviceStatuses ?? [];
  const chosenStatus = status || statuses[0]?.value || "on_track";

  // GAD-7 and PHQ-9 are filled in as their own form, and the result or outcome is written after it: this screen
  // asks for neither a status nor a result for them.
  const shownService = serviceName || component?.services[0] || "";
  const offered = component ? screenerForService(shownService) : null;

  const group: FormGroup = useMemo(() => ({ id: "service", label: "Service", relevant: null, questions: component?.questions ?? [] }), [component]);
  const map = useMemo(() => referenceMap([group], "name"), [group]);
  const extra = visibleQuestions(group, answers, map);
  const problems = problemsIn(group, answers, map, "name");

  const save = async () => {
    if (!component) {
      setProblem("Choose the programme area first.");
      return;
    }
    if (date.getTime() > Date.now() + 60_000) {
      setProblem("The service date cannot be in the future.");
      return;
    }
    if (Object.keys(problems).length) {
      setShowProblems(true);
      setProblem("Some answers below need attention.");
      return;
    }
    const chosenService = serviceName || component.services[0] || component.label;
    setSaving(true);
    const sent = await saveAndSendNow(
      { id: entryId.current, kind: "service", title: chosenService, detail: null, formId: null, projectId: projectId ?? null },
      {
        id: entryId.current,
        beneficiaryId,
        componentKey: component.key,
        serviceName: chosenService,
        serviceDate: toDay(date),
        status: chosenStatus,
        result: result.trim() || null,
        answers: answersToSend([group], answers, "name"),
      },
    );
    success();
    toast.show({ message: sent ? "Service recorded" : "Service kept on this phone. Send from Ready to send." });
    router.back();
  };

  if (setup.loading) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton rows={4} />
      </View>
    );
  }
  if (!setup.data) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The service form" onRetry={setup.refresh} />
      </View>
    );
  }

  if (screening && component) {
    const chosenService = serviceName || component.services[0] || component.label;
    return (
      <>
        <Stack.Screen options={{ title: SCREENERS[screening].name }} />
        <ScreenerForm
          code={screening}
          person={name || null}
          // Someone who came for this one form leaves; someone who picked it goes back to the choice.
          onCancel={() => (givenService ? router.back() : setScreening(null))}
          onDone={() => router.back()}
          onSubmit={(submission) =>
            saveAndSendNow(
              { id: entryId.current, kind: "service", title: chosenService, detail: submission.result, formId: null, projectId: projectId ?? null },
              { id: entryId.current, beneficiaryId, componentKey: component.key, serviceName: chosenService, ...submission },
            )
          }
        />
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 44 + 24 + insets.bottom + 48, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          {name ? <Text className="text-[15px] text-muted-foreground">For {name}</Text> : null}
          <View className="gap-item rounded-control border border-border bg-card p-inset">
            <Text className="text-[17px] font-medium">Programme area</Text>
            <ChoiceField
              label="Programme area"
              multiple={false}
              options={components.map((c) => ({ label: c.label, value: c.key, parentValue: null }))}
              value={componentKey}
              onChange={(value) => {
                setComponentKey(String(value ?? ""));
                setServiceName("");
                setScreening(null);
                setAnswers({});
                setProblem(null);
              }}
            />
          </View>
          {component && component.services.length > 0 ? (
            <View className="gap-item rounded-control border border-border bg-card p-inset">
              <Text className="text-[17px] font-medium">Service</Text>
              <ChoiceField
                label="Service"
                multiple={false}
                options={component.services.map((s) => ({ label: s, value: s, parentValue: null }))}
                value={serviceName || component.services[0]}
                onChange={(value) => {
                  setServiceName(String(value || component.services[0] || ""));
                  setProblem(null);
                }}
              />
            </View>
          ) : null}
          {offered ? (
            <View className="gap-stack rounded-card bg-card p-inset">
              <Text className="text-[17px] font-semibold">{SCREENERS[offered].name} has its own form</Text>
              <Text className="text-[15px] text-muted-foreground">
                Answer its questions first. The score is worked out for you, and you write the result or outcome after the last question.
              </Text>
            </View>
          ) : (
            <>
            <DateField label="Date of service" value={date} onChange={setDate} />
            {statuses.length > 0 ? (
              <View className="gap-item rounded-control border border-border bg-card p-inset">
                <Text className="text-[17px] font-medium">Status</Text>
                <ChoiceField
                  label="Status"
                  multiple={false}
                  options={statuses.map((s) => ({ label: s.label, value: s.value, parentValue: null }))}
                  value={chosenStatus}
                  onChange={(value) => setStatus(String(value || chosenStatus))}
                />
              </View>
            ) : null}
            <View className="gap-item rounded-control border border-border bg-card p-inset">
              <Text className="text-[17px] font-medium">Result or outcome</Text>
              <Input value={result} onChangeText={setResult} multiline placeholder="What was found or done" accessibilityLabel="Result or outcome" />
            </View>
            {extra.map((question) => {
              const key = answerKey(question, "name");
              return (
                <QuestionField
                  key={question.id}
                  question={question}
                  options={question.options}
                  value={answers[key]}
                  onChange={(value) => setAnswers((previous) => ({ ...previous, [key]: value }))}
                  problem={showProblems ? problems[key] : undefined}
                />
              );
            })}
            </>
          )}
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {problem}
            </Text>
          ) : null}
          {offered ? (
            <Button
              onPress={() => {
                setServiceName(shownService);
                setScreening(offered);
              }}
            >
              {`Start ${SCREENERS[offered].name}`}
            </Button>
          ) : (
            <Button disabled={saving} onPress={save}>
              {saving ? "Saving…" : "Save service"}
            </Button>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
