import * as Crypto from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomBar } from "@/components/check-row";
import { FieldCard } from "@/components/field-card";
import { ChoiceField } from "@/components/form/ChoiceField";
import { EmptyState } from "@/components/native";
import { QuizResultView } from "@/components/quiz-result";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { quizDevice } from "@/lib/device";
import { ApiError, getQuiz, submitQuiz, type GetQuizOutput, type SubmitQuizOutput } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { asTest, answeredCount, answersToSend, clock, firstUnanswered, matchingProgress, progressKey, questionsFor, secondsLeft, testName, toggleChoice, type QuizProgress } from "@/lib/quiz-core";
import { renewSignIn, serverReason } from "@/lib/renew";
import { refreshSaved, useSaved } from "@/lib/saved";
import { readJson, removeKey, writeJson } from "@/lib/storage";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { withTimeout } from "@/lib/timeout";
import { cn } from "@/lib/utils";

type Quiz = GetQuizOutput;
type Question = Quiz["questions"][number];
type Phase = "intro" | "questions" | "result";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const BAR = 44 + 12 + 12;

function Fact({ icon, android, text }: { icon: SFSymbol; android: AndroidSymbol; text: string }) {
  const c = useThemeColors();
  return (
    <View className="flex-row items-center gap-item">
      <SymbolView {...symbolProps(icon, { android })} size={22} tintColor={c.primary} />
      <Text className="flex-1 text-[17px] leading-[22px]">{text}</Text>
    </View>
  );
}

function Option({ letter, label, selected, many, onPress }: { letter: string; label: string; selected: boolean; many: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole={many ? "checkbox" : "radio"}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      className={cn("min-h-[56px] flex-row items-center gap-item rounded-card border-2 px-inset py-item active:opacity-80", selected ? "border-primary bg-primary/10" : "border-border bg-card")}
    >
      <View className={cn("h-[32px] w-[32px] items-center justify-center rounded-control", selected ? "bg-primary" : "bg-muted")}>
        <Text className={cn("text-[15px] font-bold", selected ? "text-primary-foreground" : "text-muted-foreground")}>{letter}</Text>
      </View>
      <Text className={cn("flex-1 text-[17px] leading-[22px]", selected ? "font-semibold" : null)}>{label}</Text>
    </Pressable>
  );
}

/** One quiz: what it is, its questions one at a time, and the score at the end. Nothing here shows other people's results. */
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  // Not read again by itself: a quiz must not change under someone who is answering it.
  const quiz = useSaved(id ? `quiz:${id}` : null, async () => withTimeout(getQuiz({ id: id ?? "", ...(await quizDevice()) })), { live: false });
  const data = quiz.data;

  const [phase, setPhase] = useState<Phase>("intro");
  const [progress, setProgress] = useState<QuizProgress | null>(null);
  const [resume, setResume] = useState<QuizProgress | null>(null);
  const [participant, setParticipant] = useState("");
  const [section, setSection] = useState("");
  const [result, setResult] = useState<SubmitQuizOutput | null>(null);
  const [fresh, setFresh] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const scroll = useRef<ScrollViewInstance>(null);
  // What the last try to send a waiting attempt to KoboToolbox again came to, when it differs from what is shown.
  const [delivery, setDelivery] = useState<{ kobo: "sent" | "waiting"; koboNote: string | null } | null>(null);
  const [resendProblem, setResendProblem] = useState<string | null>(null);

  const test = asTest(data?.test);
  const key = id ? progressKey(id, test) : null;

  // An attempt started earlier and not sent is waiting where it was left.
  useEffect(() => {
    setResume(null);
    if (!data || !key) return;
    let live = true;
    void readJson<QuizProgress>(key).then((saved) => {
      if (!live) return;
      const matched = matchingProgress(saved, test);
      setResume(matched);
      if (matched?.participant) setParticipant(matched.participant);
      if (matched?.section) setSection(matched.section);
    });
    return () => {
      live = false;
    };
  }, [data, key, test]);

  useEffect(() => {
    if (!data || participant) return;
    if (data.participant) setParticipant(data.participant);
  }, [data, participant]);
  useEffect(() => {
    if (!data || section) return;
    const only = data.sections.length === 1 ? data.sections[0] : undefined;
    if (only) setSection(only.code);
  }, [data, section]);

  const questions = useMemo<Question[]>(() => (data ? questionsFor(data.questions, progress?.section ?? (section || null)) : []), [data, progress?.section, section]);
  const answers = progress?.answers ?? {};
  const at = Math.min(progress?.at ?? 0, Math.max(0, questions.length - 1));
  const question = questions[at];
  const done = answeredCount(questions, answers);
  const left = progress ? secondsLeft(progress.startedAt, data?.timeLimitMinutes ?? null, now) : null;

  const keep = useCallback(
    (next: QuizProgress) => {
      setProgress(next);
      if (key) void writeJson(key, next);
    },
    [key],
  );

  const start = () => {
    if (!data) return;
    const matched = matchingProgress(resume, test, section);
    const next: QuizProgress =
      matched
        ? { ...matched, participant: participant || null }
        : { attemptId: Crypto.randomUUID(), startedAt: new Date().toISOString(), test, answers: {}, at: 0, participant: participant || null, section: section || null };
    setProblem(null);
    setNow(Date.now());
    keep(next);
    setPhase("questions");
  };

  const send = useCallback(
    async (attempt: QuizProgress) => {
      if (!id || !data) return;
      setSending(true);
      setProblem(null);
      const asked = questionsFor(data.questions, attempt.section);
      const body = { attemptId: attempt.attemptId, quizId: id, test: attempt.test, answers: answersToSend(asked, attempt.answers), startedAt: attempt.startedAt, participant: attempt.participant, section: attempt.section };
      const call = async () => withTimeout(submitQuiz({ ...body, ...(await quizDevice()) }), 45_000);
      try {
        let scored: SubmitQuizOutput;
        try {
          scored = await call();
        } catch (first) {
          // A sign-in the server no longer accepts is renewed once, quietly, and the quiz sent again.
          if (!(first instanceof ApiError && first.status === 401 && (await renewSignIn()))) throw first;
          scored = await call();
        }
        if (key) await removeKey(key);
        setResume(null);
        setProgress(null);
        setResult(scored);
        setDelivery(null);
        setResendProblem(null);
        setFresh(!scored.already);
        setPhase("result");
        void refreshSaved();
        void quiz.refresh();
      } catch (error) {
        const status = error instanceof ApiError ? error.status : null;
        if (status === 401) {
          setProblem("Confirm your account to send this quiz. Your answers are kept on this phone.");
          router.push("/reconnect");
        } else if (status !== null && status < 500) {
          // The server refused it and said why (the test was closed, the account is not on the project).
          setProblem(serverReason(error) || "This quiz could not be sent.");
          void quiz.refresh();
        } else {
          setProblem(status === null ? "No connection. Your answers are kept on this phone. Send again when you are online." : "The server could not score the quiz just now. Your answers are kept on this phone. Try again.");
        }
      } finally {
        setSending(false);
      }
    },
    [id, data, key, quiz.refresh],
  );

  // The score is already kept: only its copy for KoboToolbox is tried again, by opening the result on the server.
  const resend = useCallback(async () => {
    if (!id) return;
    setSending(true);
    setResendProblem(null);
    const call = async () => withTimeout(getQuiz({ id, ...(await quizDevice()) }), 45_000);
    try {
      let latest: Quiz;
      try {
        latest = await call();
      } catch (first) {
        if (!(first instanceof ApiError && first.status === 401 && (await renewSignIn()))) throw first;
        latest = await call();
      }
      const test = result?.test ?? data?.result?.test;
      const delivered = test === "pre_test" || test === "post_test" ? latest.delivery?.[test] : null;
      const matching = latest.result?.test === test ? latest.result : null;
      const kobo = delivered?.kobo ?? matching?.kobo;
      if (kobo === "sent" || kobo === "waiting") setDelivery({ kobo, koboNote: delivered?.note ?? matching?.koboNote ?? null });
      else setResendProblem("KoboToolbox did not answer about this attempt. Try again in a moment.");
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null;
      if (status === 401) {
        setResendProblem("Confirm your account to send this attempt to KoboToolbox.");
        router.push("/reconnect");
      } else {
        setResendProblem(status === null ? "No connection. Your score is saved; send it to KoboToolbox when you are online." : "The server could not send it just now. Your score is saved. Try again.");
      }
    } finally {
      setSending(false);
    }
  }, [id, result?.test, data?.result?.test]);

  // A timed quiz counts down while it is being answered and is sent when the time is up, as on the web.
  const timedOut = useRef(false);
  useEffect(() => {
    if (phase !== "questions" || !progress || !data?.timeLimitMinutes) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phase, progress, data?.timeLimitMinutes]);
  useEffect(() => {
    if (phase !== "questions" || !progress || left !== 0 || timedOut.current) return;
    timedOut.current = true;
    void send(progress);
  }, [phase, progress, left, send]);

  const answer = (value: string) => {
    if (!progress || !question) return;
    tick();
    keep({ ...progress, answers: { ...progress.answers, [question.id]: value } });
  };
  const go = (to: number) => {
    if (!progress) return;
    keep({ ...progress, at: Math.max(0, Math.min(questions.length - 1, to)) });
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/quizzes"));

  if (!data) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Quiz" }} />
        {quiz.loading ? <ListSkeleton rows={5} /> : <LoadProblem what="This quiz" onRetry={() => void quiz.refresh()} />}
      </View>
    );
  }

  const content = { paddingHorizontal: 20, paddingTop: 16, gap: 32, width: "100%", maxWidth: 560, alignSelf: "center" } as const;

  // The score: one just earned, or the one held from before when this test is already taken or the quiz is closed.
  const kept = phase === "result" ? result : phase === "intro" && data.state !== "open" ? data.result : null;
  const held = kept && delivery ? { ...kept, ...delivery } : kept;
  if (held) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Quiz" }} />
        <ScrollView contentContainerStyle={{ ...content, paddingBottom: insets.bottom + 32 }}>
          {data.state === "closed" && phase !== "result" ? <Text className="text-[15px] leading-[22px] text-muted-foreground">This quiz is closed for now. Here is your latest result.</Text> : null}
          <QuizResultView
            result={held}
            fresh={phase === "result" && fresh}
            sending={sending}
            sendProblem={resendProblem}
            justSent={delivery?.kobo === "sent" && kept?.kobo === "waiting"}
            onSendToKobo={held.kobo === "waiting" ? () => void resend() : undefined}
            onDone={leave}
          />
        </ScrollView>
      </View>
    );
  }

  if (phase === "intro") {
    if (data.state === "closed" || data.state === "unavailable" || data.state === "done") {
      const closed = data.state === "closed";
      return (
        <View className="flex-1 bg-background">
          <Stack.Screen options={{ title: "Quiz" }} />
          <EmptyState
            systemImage={closed ? "lock" : "checkmark.seal"}
            title={closed ? "This quiz is closed for now" : data.state === "done" ? `${testName(test)} already completed` : "This quiz cannot be taken in the app"}
            description={closed ? "An administrator has not opened it yet. The Pre-test or Post-test appears here the moment it is opened." : (data.note ?? "Each test is taken once. The next one appears here when an administrator opens it.")}
            action={{ label: "Check again", onPress: () => void quiz.refresh() }}
          />
        </View>
      );
    }
    const needName = data.participants.length > 0;
    const needSection = data.sections.length > 0;
    // Each person takes each test once: a name that already holds a result cannot start it again.
    const nameTaken = needName && participant !== "" && (data.taken ?? []).includes(participant);
    const ready = (!needName || participant !== "") && (!needSection || section !== "") && !nameTaken;
    const asked = questionsFor(data.questions, section || null).length;
    const continuing = matchingProgress(resume, test, section) !== null;
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Quiz" }} />
        <ScrollView contentContainerStyle={{ ...content, paddingBottom: BAR + insets.bottom + 32 }}>
          {quiz.offline ? <SavedCopyNote /> : null}
          <View className="gap-item">
            <Text className="text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
              {testName(test)}
            </Text>
            <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px]">
              {data.title}
            </Text>
            {data.description ? <Text className="text-[17px] leading-[24px] text-muted-foreground">{data.description}</Text> : null}
          </View>

          {needName || needSection ? (
            <View className="gap-item">
              {needName ? (
                <FieldCard label="Your name" hint="Pick your name as it appears on the training list." required>
                  <ChoiceField label="Your name" multiple={false} options={data.participants.map((name) => ({ value: name, label: name, parentValue: null }))} value={participant} onChange={(value) => setParticipant(String(value ?? ""))} />
                  {nameTaken ? (
                    <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[22px] text-destructive">
                      {participant} has already taken the {testName(test)} of this quiz. Each person takes it once. Pick your own name to continue.
                    </Text>
                  ) : null}
                </FieldCard>
              ) : null}
              {needSection ? (
                <FieldCard label="Intervention you were trained on" hint="You are asked the questions for this one." required>
                  <ChoiceField label="Intervention" multiple={false} options={data.sections.map((item) => ({ value: item.code, label: item.label, parentValue: null }))} value={section} onChange={(value) => setSection(String(value ?? ""))} />
                </FieldCard>
              ) : null}
            </View>
          ) : null}

          <View className="gap-inset">
            <Fact icon="list.bullet" android="format_list_bulleted" text={asked === 1 ? "1 question, answered one at a time" : `${asked} questions, answered one at a time`} />
            {data.timeLimitMinutes ? <Fact icon="clock" android="schedule" text={`${data.timeLimitMinutes} minutes. The clock keeps running once you start, and the quiz is sent when the time is up.`} /> : null}
            <Fact icon="rosette" android="military_tech" text={`Pass mark ${Math.round(data.passingScore)}%`} />
            <Fact icon="checkmark.seal" android="verified" text="Your score is shown as soon as you send your answers. Each person takes each test once." />
          </View>
          {continuing ? <Text className="text-[15px] text-muted-foreground">You started this quiz earlier. Your answers so far are kept on this phone.</Text> : null}
        </ScrollView>
        <BottomBar bottomInset={insets.bottom}>
          <Button className="min-h-[52px]" disabled={!ready || asked === 0} onPress={start}>
            {continuing ? "Continue the quiz" : `Start the ${testName(test).toLowerCase()}`}
          </Button>
        </BottomBar>
      </View>
    );
  }

  // The questions, one at a time.
  const last = at === questions.length - 1;
  const waiting = firstUnanswered(questions, answers);
  const value = question ? (answers[question.id] ?? "") : "";
  const chosen = value.split(/\s+/).filter(Boolean);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Quiz" }} />
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...content, gap: 16, paddingBottom: BAR + insets.bottom + 48 }}>
          <View className="gap-stack">
            <View className="flex-row items-center justify-between gap-item">
              <Text className="flex-1 text-[15px] font-semibold text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                Question {at + 1} of {questions.length}
              </Text>
              {left !== null ? (
                <View accessibilityLabel={`Time left ${clock(left)}`} className={cn("flex-row items-center gap-inline rounded-control px-stack py-inline", left < 60 ? "bg-destructive/15" : "bg-muted")}>
                  <SymbolView {...symbolProps("clock")} size={16} tintColor={left < 60 ? c.destructive : c.mutedForeground} />
                  <Text className={cn("text-[15px] font-semibold", left < 60 ? "text-destructive" : "text-foreground")} style={{ fontVariant: ["tabular-nums"] }}>
                    {clock(left)}
                  </Text>
                </View>
              ) : null}
            </View>
            <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: questions.length, now: done }} className="h-[6px] overflow-hidden rounded-full bg-muted">
              <View className="h-[6px] rounded-full bg-primary" style={{ width: `${questions.length ? (done / questions.length) * 100 : 0}%` }} />
            </View>
          </View>

          {question ? (
            <View className="gap-inset">
              <Text accessibilityRole="header" className="text-[20px] font-semibold leading-[28px]">
                {question.text}
              </Text>
              {question.kind === "number" ? (
                <Input accessibilityLabel="Your answer" keyboardType="number-pad" value={value} onChangeText={(text) => answer(text.replace(/[^\d-]/g, "").slice(0, 9))} placeholder="Type a number" />
              ) : (
                <View accessibilityRole={question.kind === "many" ? undefined : "radiogroup"} className="gap-stack">
                  {question.kind === "many" ? <Text className="text-[15px] text-muted-foreground">Choose all that apply.</Text> : null}
                  {question.options.map((option, index) => (
                    <Option
                      key={option.value}
                      letter={LETTERS[index] ?? String(index + 1)}
                      label={option.label}
                      many={question.kind === "many"}
                      selected={question.kind === "many" ? chosen.includes(option.value) : value === option.value}
                      onPress={() => answer(question.kind === "many" ? toggleChoice(value, option.value) : option.value)}
                    />
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {problem ? (
            <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[22px] text-destructive">
              {problem}
            </Text>
          ) : null}
          {last && waiting >= 0 ? (
            <Text className="text-[15px] leading-[22px] text-muted-foreground">
              {questions.length - done === 1 ? "1 question is still unanswered." : `${questions.length - done} questions are still unanswered.`} Every question needs an answer before the quiz is sent.
            </Text>
          ) : null}
        </ScrollView>
        <BottomBar bottomInset={insets.bottom}>
          <View className="flex-row gap-item">
            <Button variant="tinted" className="flex-1" disabled={at === 0 || sending} onPress={() => go(at - 1)}>
              Previous
            </Button>
            {!last ? (
              <Button className="flex-[2]" disabled={sending} onPress={() => go(at + 1)}>
                Next
              </Button>
            ) : waiting >= 0 ? (
              <Button className="flex-[2]" disabled={sending} onPress={() => go(waiting)}>
                Go to unanswered
              </Button>
            ) : (
              <Button className="flex-[2]" disabled={sending || !progress} onPress={() => progress && void send(progress)}>
                {sending ? "Scoring your answers…" : "Send and see my score"}
              </Button>
            )}
          </View>
        </BottomBar>
      </View>
    </KeyboardAvoidingView>
  );

}
