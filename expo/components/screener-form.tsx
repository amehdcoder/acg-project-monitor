import { SymbolView } from "expo-symbols";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { success, tick } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/motion";
import {
  answeredCount,
  DIFFICULTIES,
  FREQUENCIES,
  itemKey,
  scoreScreener,
  SCREENERS,
  type ScreenerCode,
  type ScreenerScore,
} from "@/lib/screeners";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

// The web form's colours: green for GAD-7, violet for PHQ-9, each with a dark counterpart.
const LOOK = {
  gad_7: {
    band: "bg-emerald-800 dark:bg-emerald-900",
    intro: "bg-emerald-50 dark:bg-emerald-950",
    tile: "bg-emerald-100 dark:bg-emerald-900",
    bar: "bg-emerald-600",
    on: "border-emerald-600 bg-emerald-600",
    button: "bg-emerald-700 active:bg-emerald-800",
    icon: "brain.head.profile",
  },
  phq_9: {
    band: "bg-violet-800 dark:bg-violet-900",
    intro: "bg-violet-50 dark:bg-violet-950",
    tile: "bg-violet-100 dark:bg-violet-900",
    bar: "bg-violet-600",
    on: "border-violet-600 bg-violet-600",
    button: "bg-violet-700 active:bg-violet-800",
    icon: "cloud.rain",
  },
} as const;

// The stored interpretation carries this note as the web app writes it; on screen it is shown as its own line.
const URGENT_NOTE = /\s*⚠ Item 9 endorsed — assess suicide risk immediately\./;

const two = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

export interface ScreenerSubmission {
  serviceDate: string;
  status: string;
  result: string;
  answers: Record<string, unknown>;
}

interface Props {
  code: ScreenerCode;
  person: string | null;
  /** Keeps the assessment and tries to send it; resolves true when the server has it, null when it could not be kept at all. */
  onSubmit: (submission: ScreenerSubmission) => Promise<boolean | null>;
  onCancel: () => void;
  onDone: () => void;
}

/** GAD-7 or PHQ-9 as the web app shows it: coloured header, progress, the frequency grid, then the score. */
export function ScreenerForm({
  code,
  person,
  onSubmit,
  onCancel,
  onDone,
}: Props) {
  const screener = SCREENERS[code];
  const look = LOOK[code];
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [date, setDate] = useState(() => new Date());
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The result or outcome is written after the questions, with the score in view.
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState<{
    score: ScreenerScore;
    sent: boolean;
  } | null>(null);

  const total = screener.items.length;
  const answered = answeredCount(screener, responses);
  const set = (key: string, value: string) => {
    tick();
    setProblem(null);
    setResponses((previous) => ({ ...previous, [key]: value }));
  };

  const review = () => {
    if (answered < total) {
      setProblem(
        `Please answer all ${total} questions. ${total - answered} still to answer.`,
      );
      return;
    }
    if (date.getTime() > Date.now() + 60_000) {
      setProblem("The assessment date cannot be in the future.");
      return;
    }
    setProblem(null);
    setReviewing(true);
  };

  const submit = async () => {
    setSaving(true);
    const score = scoreScreener(code, responses);
    const kept = Object.fromEntries(
      Object.entries(responses).filter(([, value]) => value.trim() !== ""),
    );
    const line = `Score ${score.score} — ${score.severity}`;
    const outcomeNote = note.trim();
    const sent = await onSubmit({
      serviceDate: toDay(date),
      status: score.status,
      result: outcomeNote ? `${line}. ${outcomeNote}` : line,
      answers: {
        form_code: code,
        responses: kept,
        score: score.score,
        severity: score.severity,
        interpretation: score.interpretation,
        ...(outcomeNote ? { outcome_note: outcomeNote } : {}),
      },
    });
    if (sent === null) {
      setSaving(false);
      setProblem("This phone could not keep this assessment, and it could not be sent. Stay on this page, free some space on the phone or find signal, then save again.");
      return;
    }
    success();
    setSaving(false);
    setOutcome({ score, sent });
  };

  const band = (
    <View className={`${look.band} items-center gap-inline px-margin py-inset`}>
      <Text
        accessibilityRole="header"
        className="text-[22px] font-bold text-white"
      >
        {screener.name}
      </Text>
      <Text className="text-[15px] text-white/80">{screener.subtitle}</Text>
      {person ? (
        <Text className="pt-inline text-center text-[13px] text-white/85">
          {person}
        </Text>
      ) : null}
    </View>
  );

  const scoreLines = (score: ScreenerScore) => (
    <>
      <Text
        accessibilityLabel={`Score ${score.score}`}
        className="text-[44px] font-bold leading-[50px]"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {score.score}
      </Text>
      <Text className="text-center text-[19px] font-semibold">
        {score.severity}
      </Text>
      <Text className="text-center text-[15px] text-muted-foreground">
        {score.interpretation.replace(URGENT_NOTE, "").trim()}
      </Text>
      {score.urgent ? (
        <Text className="text-center text-[15px] font-semibold text-destructive">
          Question 9 was answered above "Not at all". Assess suicide risk
          immediately.
        </Text>
      ) : null}
    </>
  );

  if (reviewing && !outcome) {
    const score = scoreScreener(code, responses);
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
      >
        <View className="flex-1 bg-background">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingBottom: 48 + 24 + insets.bottom + 48,
            }}
          >
            {band}
            <View
              className="gap-group px-margin pt-group"
              style={{ width: "100%", maxWidth: 560, alignSelf: "center" }}
            >
              <View className="items-center gap-item rounded-card bg-card px-inset py-group">
                {scoreLines(score)}
              </View>
              <View className="gap-stack">
                <Text
                  accessibilityRole="header"
                  className="text-[17px] font-semibold"
                >
                  Result or outcome
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  The score is saved with the assessment. Add what was found
                  or agreed with the person, and any next step.
                </Text>
                <Input
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={500}
                  placeholder="For example, counselled and booked for review in two weeks"
                  accessibilityLabel="Result or outcome"
                />
              </View>
            </View>
          </ScrollView>
          <View
            className="absolute bottom-0 left-0 right-0 border-t-hairline border-border bg-background px-margin pt-item"
            style={{ paddingBottom: insets.bottom + 12 }}
          >
            <View className="flex-row gap-stack">
              <Button
                variant="ghost"
                disabled={saving}
                onPress={() => setReviewing(false)}
              >
                Back to questions
              </Button>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={submit}
                className={`min-h-[48px] flex-1 items-center justify-center rounded-control px-3 py-3 ${look.button}`}
              >
                <Text className="text-center font-semibold text-white">
                  {saving ? "Saving…" : "Save assessment"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  if (outcome) {
    return (
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {band}
        {/* The animated wrapper carries no classes: only plain views take them reliably. */}
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(400)}
          style={{ width: "100%", maxWidth: 560, alignSelf: "center" }}
        >
          <View className="mx-margin mt-group items-center gap-item rounded-card bg-card px-inset py-group">
            <View
              className={`h-[56px] w-[56px] items-center justify-center rounded-full ${look.tile}`}
            >
              <SymbolView
                {...symbolProps("checkmark")}
                size={28}
                tintColor={c.foreground}
              />
            </View>
            {scoreLines(outcome.score)}
            {note.trim() ? (
              <Text className="text-center text-[15px]">{note.trim()}</Text>
            ) : null}
            {outcome.sent ? null : (
              <Text className="text-center text-[13px] text-muted-foreground">
                Kept on this phone. Send it from Ready to send when there is
                signal.
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={onDone}
              className={`mt-stack min-h-[48px] items-center justify-center self-stretch rounded-control px-4 ${look.button}`}
            >
              <Text className="text-center font-semibold text-white">Back to record</Text>
            </Pressable>
          </View>
        </Animated.View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
    >
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(350)}
        style={{ flex: 1 }}
      >
        <View className="flex-1 bg-background">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            stickyHeaderIndices={[1]}
            contentContainerStyle={{
              paddingBottom: 48 + 24 + insets.bottom + 48,
            }}
          >
            {band}
            <View className="flex-row items-center gap-item border-b-hairline border-border bg-background px-margin py-item">
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: total, now: answered }}
                className="h-[6px] flex-1 overflow-hidden rounded-full bg-muted"
              >
                <View
                  className={`h-full rounded-full ${look.bar}`}
                  style={{
                    width: `${Math.max(Math.round((answered / total) * 100), 4)}%`,
                  }}
                />
              </View>
              <Text
                className="text-[15px] font-medium text-muted-foreground"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {answered} of {total}
              </Text>
            </View>
            <View
              className="gap-group px-margin pt-inset"
              style={{ width: "100%", maxWidth: 640, alignSelf: "center" }}
            >
              <View
                className={`flex-row gap-item rounded-card p-inset ${look.intro}`}
              >
                <View
                  className={`h-[40px] w-[40px] items-center justify-center rounded-control ${look.tile}`}
                >
                  <SymbolView
                    {...symbolProps(look.icon)}
                    size={22}
                    tintColor={c.foreground}
                  />
                </View>
                <Text className="flex-1 text-[15px]">{screener.intro}</Text>
              </View>

              <DateField
                label="Date of assessment"
                value={date}
                onChange={setDate}
              />

              <View className="gap-item">
                <Text
                  accessibilityRole="header"
                  className="text-[17px] font-bold"
                >
                  Over the last 2 weeks, how often have you been bothered by the
                  following problems?
                </Text>
                <View className="overflow-hidden rounded-card bg-card">
                  <View className="flex-row items-end border-b-hairline border-border px-stack pb-stack pt-item">
                    <View className="flex-1" />
                    {FREQUENCIES.map((frequency) => (
                      <View
                        key={frequency.value}
                        className="w-[44px] items-center"
                      >
                        <Text className="text-center text-[11px] leading-[13px] text-muted-foreground">
                          {frequency.label}
                        </Text>
                        <Text className="text-[11px] text-muted-foreground">
                          {frequency.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {screener.items.map((label, index) => {
                    const key = itemKey(screener, index);
                    return (
                      <View
                        key={key}
                        accessibilityRole="radiogroup"
                        accessibilityLabel={label}
                        className={
                          index < total - 1
                            ? "flex-row items-center border-b-hairline border-border px-stack py-stack"
                            : "flex-row items-center px-stack py-stack"
                        }
                      >
                        <View className="flex-1 flex-row gap-inline pr-stack">
                          <Text className="text-[15px] text-muted-foreground">
                            {index + 1}.
                          </Text>
                          <Text className="flex-1 text-[15px]">{label}</Text>
                        </View>
                        {FREQUENCIES.map((frequency) => {
                          const selected = responses[key] === frequency.value;
                          return (
                            <Pressable
                              key={frequency.value}
                              accessibilityRole="radio"
                              accessibilityLabel={`${label}: ${frequency.label}`}
                              accessibilityState={{ checked: selected }}
                              aria-checked={selected}
                              onPress={() => set(key, frequency.value)}
                              className="min-h-[44px] w-[44px] items-center justify-center active:opacity-60"
                            >
                              <View
                                className={`h-[24px] w-[24px] items-center justify-center rounded-full border-2 ${selected ? look.on : "border-muted-foreground/50 bg-background"}`}
                              >
                                {selected ? (
                                  <View className="h-[9px] w-[9px] rounded-full bg-white" />
                                ) : null}
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              </View>

              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={screener.functionalLabel}
                className="gap-stack"
              >
                <Text className="text-[15px] font-semibold">
                  {screener.functionalLabel}
                </Text>
                <View className="flex-row flex-wrap gap-stack">
                  {DIFFICULTIES.map((difficulty) => {
                    const selected =
                      responses[screener.functionalKey] === difficulty.value;
                    return (
                      <Pressable
                        key={difficulty.value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        aria-checked={selected}
                        onPress={() =>
                          set(screener.functionalKey, difficulty.value)
                        }
                        className={`min-h-[48px] justify-center rounded-control border px-item py-stack active:opacity-70 ${selected ? "border-foreground bg-muted" : "border-border bg-card"}`}
                        style={{ flexGrow: 1, flexBasis: "45%" }}
                      >
                        <Text
                          className={
                            selected
                              ? "text-[15px] font-semibold"
                              : "text-[15px]"
                          }
                        >
                          {difficulty.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {screener.onsetKey ? (
                <View className="gap-stack">
                  <Text className="text-[15px] font-semibold">
                    When did the symptoms begin?
                  </Text>
                  <Input
                    value={responses[screener.onsetKey] ?? ""}
                    onChangeText={(value) =>
                      setResponses((previous) => ({
                        ...previous,
                        [screener.onsetKey ?? ""]: value,
                      }))
                    }
                    placeholder="For example, three months ago"
                    accessibilityLabel="When did the symptoms begin?"
                  />
                </View>
              ) : null}
            </View>
          </ScrollView>
          <View
            className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item"
            style={{ paddingBottom: insets.bottom + 12 }}
          >
            {problem ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-[13px] text-destructive"
              >
                {problem}
              </Text>
            ) : null}
            <View className="flex-row gap-stack">
              <Button variant="ghost" onPress={onCancel}>
                Cancel
              </Button>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={review}
                className={`min-h-[48px] flex-1 items-center justify-center rounded-control px-3 py-3 ${look.button}`}
              >
                <Text className="text-center font-semibold text-white">Continue to result</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
