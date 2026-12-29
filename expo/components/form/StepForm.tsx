import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from "react";
import { SymbolView } from "expo-symbols";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SectionList,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadProblem } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { today } from "@/lib/dates";
import {
  answerKey,
  isEmpty,
  optionsFor,
  placeFor,
  problemsIn,
  referenceMap,
  visibleGroups,
  visibleQuestions,
  type FormGroup,
  type FormQuestion,
  type KeyBy,
} from "@/lib/forms/logic";
import type { FormTheme } from "@/lib/forms/look";
import { errorsIn, overviewOf } from "@/lib/forms/overview";
import { usePlaces } from "@/lib/places";
import { linkPlaces } from "@/lib/places-core";
import type { Responses } from "@/lib/forms/skipLogic";
import { symbolProps } from "@/lib/symbols";
import { readStored, removeKey, writeJson } from "@/lib/storage";
import { useThemeColors } from "@/lib/theme";

import { FormLookProvider, useLookFor } from "./look";
import { QuestionField } from "./QuestionField";

export interface Draft {
  answers: Responses;
  step: number;
}

/** Where unfinished answers are kept. Forms keep them as an entry in Drafts; other screens under a plain key. */
export interface DraftStore {
  load: () => Promise<Draft | null>;
  /** Resolves false when the phone could not keep the draft. */
  save: (draft: Draft) => void | Promise<unknown>;
  /** Called once the answers have been handed over, when a plain draft is no longer needed. */
  clear: () => void | Promise<unknown>;
}

function keyedStore(draftKey: string): DraftStore {
  return {
    // Rejects when the phone could not read it, so answers typed earlier are never replaced by an empty form.
    load: async () => {
      const stored = await readStored<Draft>(`draft:${draftKey}`);
      if (!stored.ok && !stored.damaged) throw new Error("The draft could not be read");
      return stored.ok ? stored.value : null;
    },
    save: (draft) => writeJson(`draft:${draftKey}`, draft),
    clear: () => removeKey(`draft:${draftKey}`),
  };
}

/** What the screen around the form can ask of it, from its header. */
export interface StepFormTools {
  /** Opens or closes the whole form on one screen. */
  overview: () => void;
  /** Checks every section and opens the first answer with a problem. */
  check: () => void;
}

interface Props {
  groups: FormGroup[];
  keyBy: KeyBy;
  /** Where the unfinished answers are kept on the phone, so leaving midway loses nothing. */
  draftKey: string;
  /** Replaces the plain key above. Give a stable object: a new one reloads the answers. */
  store?: DraftStore;
  submitLabel: string;
  /** The form's own look from the web Form Builder; without one the app's look is used. */
  theme?: FormTheme | null | undefined;
  /** Filled with the form's tools, for the header of the screen around it. */
  tools?: RefObject<StepFormTools | null>;
  /** A rule beyond the questions' own, run by a check for errors once they all pass. */
  extraCheck?: (answers: Responses) => string | null;
  /** Told the first time the person changes an answer. */
  onTouch?: () => void;
  /** Offers "Save as draft" beside the last button; called once the answers are stored, to leave the form. */
  onSaveDraft?: () => void;
  /** Sends the finished answers. Resolves with a problem to show, or null when it is done. */
  onSubmit: (answers: Responses) => Promise<string | null>;
}

/** One section per screen, with Back and Next in thumb reach, and a draft saved as the person types. */
export function StepForm({
  groups: given,
  keyBy,
  draftKey,
  store: givenStore,
  submitLabel,
  theme,
  tools,
  extraCheck,
  onTouch,
  onSaveDraft,
  onSubmit,
}: Props) {
  // State, LGA and Ward questions get their lists from the national registry kept on this phone.
  const places = usePlaces();
  const groups = useMemo(() => linkPlaces(given, places), [given, places]);
  const look = useLookFor(theme);
  const keyed = useMemo(() => keyedStore(draftKey), [draftKey]);
  const store = givenStore ?? keyed;
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [answers, setAnswers] = useState<Responses>({});
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  // True when the answers kept on the phone could not be read: the form stays closed rather than opening empty.
  const [unread, setUnread] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [showProblems, setShowProblems] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const [overview, setOverview] = useState(false);
  const toast = useToast();
  const list = useRef<FlatList<FormQuestion>>(null);
  const touched = useRef(false);
  // The question to bring into view once its section is on screen.
  const pending = useRef<string | null>(null);

  const map = useMemo(() => referenceMap(groups, keyBy), [groups, keyBy]);
  const keyOfId = useCallback((id: string) => map[id] ?? id, [map]);

  // The saved draft comes back first; dates that default to today are filled where nothing was answered.
  useEffect(() => {
    let live = true;
    setUnread(false);
    store.load().then((draft) => {
      if (!live) return;
      // An opened form the person has not touched leaves nothing behind; a reopened draft is kept up to date.
      touched.current = draft !== null;
      const start: Responses = { ...(draft?.answers ?? {}) };
      for (const group of groups) {
        for (const q of group.questions) {
          const key = answerKey(q, keyBy);
          if (q.defaultToday && isEmpty(start[key])) start[key] = today();
        }
      }
      setAnswers(start);
      setStep(draft?.step ?? 0);
      setReady(true);
    }, () => live && setUnread(true));
    return () => {
      live = false;
    };
  }, [store, groups, keyBy, attempt]);

  // Saved shortly after each change, and at once when the person leaves the screen, so nothing typed is lost.
  const latest = useRef<Draft | null>(null);
  const finished = useRef(false);
  useEffect(() => {
    if (!ready || !touched.current) return;
    const draft = { answers, step };
    latest.current = draft;
    const timer = setTimeout(() => void store.save(draft), 300);
    return () => clearTimeout(timer);
  }, [answers, step, ready, store]);
  useEffect(() => {
    const now = () => {
      if (latest.current && !finished.current) void store.save(latest.current);
    };
    // A phone may close an app left in the background without warning: what was just typed is kept before that.
    const leaving = AppState.addEventListener("change", (state) => {
      if (state !== "active") now();
    });
    return () => {
      leaving.remove();
      now();
    };
  }, [store]);

  const shownGroups = useMemo(
    () => visibleGroups(groups, answers, map),
    [groups, answers, map],
  );
  const index = Math.min(step, Math.max(0, shownGroups.length - 1));
  const group = shownGroups[index];
  const questions = useMemo(
    () => (group ? visibleQuestions(group, answers, map) : []),
    [group, answers, map],
  );
  const problems = useMemo(
    () => (group ? problemsIn(group, answers, map, keyBy) : {}),
    [group, answers, map, keyBy],
  );
  const last = index >= shownGroups.length - 1;

  const setAnswer = useCallback(
    (question: FormQuestion, value: unknown) => {
      if (!touched.current) onTouch?.();
      touched.current = true;
      setSendProblem(null);
      setAnswers((previous) => {
        const next = { ...previous, [answerKey(question, keyBy)]: value };
        // A changed parent empties the cascading choices that depended on its old answer, and theirs in turn
        // (a new State empties the LGA and the Ward).
        const cleared = new Set<string>();
        const clear = (parentId: string) => {
          for (const g of groups) {
            for (const child of g.questions) {
              if (child.cascadeParentId !== parentId || cleared.has(child.id))
                continue;
              cleared.add(child.id);
              delete next[answerKey(child, keyBy)];
              clear(child.id);
            }
          }
        };
        clear(question.id);
        return next;
      });
    },
    [groups, keyBy, onTouch],
  );

  const go = (to: number) => {
    setStep(to);
    setShowProblems(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  // Brings the first answer with a problem into view, as the web form does.
  const showFirstProblem = () => {
    const first = questions.findIndex(
      (question) => problems[answerKey(question, keyBy)],
    );
    if (first >= 0)
      list.current?.scrollToIndex({
        index: first,
        animated: true,
        viewPosition: 0,
        viewOffset: 12,
      });
  };

  // The whole form on one screen, as KoboCollect's "Go to": built only while it is open.
  const sections = useMemo(
    () => (overview ? overviewOf(groups, answers, keyBy) : []),
    [overview, groups, answers, keyBy],
  );

  const jump = (to: number, questionId: string | null) => {
    pending.current = questionId;
    setOverview(false);
    setStep(to);
    if (!questionId) list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  useEffect(() => {
    if (overview || !pending.current) return;
    const at = questions.findIndex((question) => question.id === pending.current);
    pending.current = null;
    if (at < 0) return;
    const timer = setTimeout(
      () => list.current?.scrollToIndex({ index: at, animated: false, viewPosition: 0, viewOffset: 12 }),
      80,
    );
    return () => clearTimeout(timer);
  }, [overview, questions]);

  // The phone's own back button closes the overview instead of leaving the form.
  useEffect(() => {
    if (!overview) return;
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      setOverview(false);
      return true;
    });
    return () => handler.remove();
  }, [overview]);

  // Check for errors: every section, not only the one on screen, without finalizing anything.
  const check = () => {
    const found = errorsIn(overviewOf(groups, answers, keyBy));
    if (found.first) {
      setShowProblems(true);
      jump(found.first.section, found.first.question);
      toast.show({ message: found.count === 1 ? "1 field needs attention" : `${found.count} fields need attention` });
      return;
    }
    const extra = extraCheck?.(answers) ?? null;
    if (extra) {
      setOverview(false);
      setSendProblem(extra);
      toast.show({ message: "1 problem found. It is shown above the buttons." });
    } else toast.show({ message: "No errors found" });
  };
  useImperativeHandle(tools, () => ({ overview: () => setOverview((open) => !open), check }));

  const next = async () => {
    if (Object.keys(problems).length) {
      setShowProblems(true);
      showFirstProblem();
      return;
    }
    if (!last) {
      go(index + 1);
      return;
    }
    // Before sending, an earlier section with something missing is opened rather than sent incomplete.
    const firstBad = shownGroups.findIndex(
      (g) => Object.keys(problemsIn(g, answers, map, keyBy)).length > 0,
    );
    if (firstBad >= 0) {
      setStep(firstBad);
      setShowProblems(true);
      list.current?.scrollToOffset({ offset: 0, animated: false });
      return;
    }
    setSending(true);
    // Set before sending: the screen may close as soon as the entry is saved, and a finished form keeps no draft.
    finished.current = true;
    const problem = await onSubmit(answers);
    setSending(false);
    if (problem) {
      finished.current = false;
      setSendProblem(problem);
    } else {
      await store.clear();
    }
  };

  // Stored before the form closes, whether or not an answer was changed: the person asked for a draft.
  const keepDraft = async () => {
    setSending(true);
    touched.current = true;
    const draft = { answers, step: index };
    latest.current = draft;
    const kept = await store.save(draft);
    setSending(false);
    if (kept === false) {
      setSendProblem("This phone could not keep the draft. Free some space on the phone, then save it again.");
      return;
    }
    onSaveDraft?.();
  };

  if (unread) {
    return (
      <View className="flex-1 bg-background">
        <LoadProblem what="The answers kept on this phone" onRetry={() => setAttempt((n) => n + 1)} />
      </View>
    );
  }

  if (!ready || !group) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }

  if (overview) {
    const total = sections.reduce((sum, section) => sum + section.rows.length, 0);
    const answered = sections.reduce((sum, section) => sum + section.answered, 0);
    return (
      <FormLookProvider look={look}>
        <View className="flex-1 bg-background">
          <SectionList
            sections={sections.map((section) => ({ ...section, data: section.rows }))}
            keyExtractor={(row) => row.id}
            stickySectionHeadersEnabled={false}
            initialNumToRender={30}
            contentContainerStyle={{
              paddingBottom: 44 + 24 + insets.bottom + 32,
              width: "100%",
              maxWidth: 640,
              alignSelf: "center",
            }}
            ListHeaderComponent={
              <View className="gap-stack px-margin pb-inset pt-inset">
                <Text accessibilityRole="header" className="text-[22px] font-bold leading-[28px]">
                  Form overview
                </Text>
                <Text className="text-[15px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {answered} of {total} questions answered. Tap a question to go to it.
                </Text>
                <View className="h-[6px] overflow-hidden rounded-control bg-muted">
                  <View className="h-[6px] rounded-control bg-primary" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
                </View>
                <View className="flex-row flex-wrap gap-item pt-stack">
                  <Button variant="tinted" className="flex-1" onPress={() => setOverview(false)}>
                    Return to the form
                  </Button>
                  <Button variant="tinted" className="flex-1" onPress={check}>
                    Check for errors
                  </Button>
                </View>
              </View>
            }
            renderSectionHeader={({ section }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${section.label}, ${section.answered} of ${section.rows.length} answered, open section`}
                onPress={() => jump(section.index, null)}
                className="min-h-[44px] flex-row items-center gap-item bg-muted px-margin py-stack active:opacity-70"
              >
                <Text className="flex-1 text-[15px] font-semibold">
                  {section.index + 1}. {section.label}
                </Text>
                <Text className="text-[13px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {section.answered} of {section.rows.length}
                </Text>
              </Pressable>
            )}
            renderSectionFooter={({ section }) =>
              section.rows.length ? null : (
                <Text className="px-margin py-item text-[15px] text-muted-foreground">Nothing to answer in this section.</Text>
              )
            }
            renderItem={({ item, section, index: at }) => {
              const flagged = showProblems && item.problem;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label}, ${flagged ? item.problem : (item.answer ?? "not answered")}, go to question`}
                  onPress={() => jump(section.index, item.id)}
                  className="min-h-[56px] flex-row items-center gap-item pl-margin active:bg-muted"
                >
                  <View
                    className={
                      at < section.rows.length - 1
                        ? "flex-1 flex-row items-center gap-item border-b border-border py-item pr-margin"
                        : "flex-1 flex-row items-center gap-item py-item pr-margin"
                    }
                  >
                    <View className="flex-1 gap-inline">
                      <Text className="text-[15px] font-medium">
                        {item.label}
                        {item.required ? <Text className="text-destructive"> *</Text> : null}
                      </Text>
                      {flagged ? (
                        <Text className="text-[15px] text-destructive">{item.problem}</Text>
                      ) : item.answer !== null ? (
                        <Text className="text-[15px] text-primary">{item.answer}</Text>
                      ) : (
                        <Text className="text-[15px] text-muted-foreground">Not answered</Text>
                      )}
                    </View>
                    <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
                  </View>
                </Pressable>
              );
            }}
          />
          <View
            className="absolute bottom-0 left-0 right-0 flex-row gap-item border-t-hairline border-border bg-background px-margin pt-item"
            style={{ paddingBottom: insets.bottom + 12 }}
          >
            <Button variant="tinted" className="flex-1" onPress={() => jump(0, null)}>
              Go to start
            </Button>
            <Button className="flex-1" onPress={() => jump(Math.max(0, shownGroups.length - 1), null)}>
              Go to end
            </Button>
          </View>
        </View>
      </FormLookProvider>
    );
  }

  const missing = Object.keys(problems).length;
  const attention = showProblems && missing > 0;
  const barHeight =
    44 +
    12 +
    12 +
    insets.bottom +
    (last && onSaveDraft ? 56 : 0) +
    (attention ? 52 : 0);
  // Questions are numbered through the section; notes carry no number.
  const numbers = new Map<string, number>();
  for (const question of questions)
    if (question.type !== "note") numbers.set(question.id, numbers.size + 1);

  return (
    <FormLookProvider look={look}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
      >
        <View className="flex-1 bg-background">
          <FlatList
            ref={list}
            data={questions}
            keyExtractor={(question) => question.id}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews={false}
            initialNumToRender={30}
            onScrollToIndexFailed={(info) =>
              list.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              })
            }
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: barHeight + 32,
              gap: look.gap,
              width: "100%",
              maxWidth: 640,
              alignSelf: "center",
            }}
            ListHeaderComponent={
              <View className="gap-stack pb-stack">
                <View className="flex-row items-center gap-item">
                  <View className="h-[6px] flex-1 overflow-hidden rounded-control bg-muted">
                    <View
                      className="h-[6px] rounded-control bg-primary"
                      style={{
                        width: `${((index + 1) / shownGroups.length) * 100}%`,
                      }}
                    />
                  </View>
                  <Text
                    className="text-[13px] text-muted-foreground"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {index + 1} of {shownGroups.length}
                  </Text>
                </View>
                <Text
                  accessibilityRole="header"
                  className="text-[22px] font-bold leading-[28px]"
                >
                  {group.label}
                </Text>
              </View>
            }
            ListEmptyComponent={
              <Text className="text-[15px] text-muted-foreground">
                Nothing to answer in this section.
              </Text>
            }
            renderItem={({ item }) => {
              const key = answerKey(item, keyBy);
              const place = placeFor(item, answers, keyOfId, places);
              return (
                <QuestionField
                  question={item}
                  options={place ? place.options : optionsFor(item, answers, keyOfId)}
                  placeWaiting={place?.waiting}
                  value={answers[key]}
                  onChange={(value) => setAnswer(item, value)}
                  problem={showProblems ? problems[key] : undefined}
                  number={numbers.get(item.id)}
                />
              );
            }}
          />
          <View
            className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item"
            style={{ paddingBottom: insets.bottom + 12 }}
          >
            {attention ? (
              <View className="items-center">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLiveRegion="polite"
                  accessibilityHint="Shows the first one"
                  onPress={showFirstProblem}
                  className="min-h-[44px] flex-row items-center gap-stack rounded-full bg-destructive px-inset active:opacity-80"
                >
                  <SymbolView
                    {...symbolProps("exclamationmark.triangle.fill", {
                      android: "warning",
                    })}
                    size={16}
                    tintColor={c.destructiveForeground}
                  />
                  <Text className="text-[15px] font-semibold text-destructive-foreground">
                    {missing === 1
                      ? "1 field needs attention"
                      : `${missing} fields need attention`}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {sendProblem ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-[13px] text-destructive"
              >
                {sendProblem}
              </Text>
            ) : null}
            {last && onSaveDraft ? (
              <>
                <View className="flex-row items-center gap-item">
                  {index > 0 ? (
                    <Button
                      variant="ghost"
                      disabled={sending}
                      onPress={() => go(index - 1)}
                    >
                      Back
                    </Button>
                  ) : null}
                  <Text className="flex-1 text-[13px] text-muted-foreground">
                    End of the form. Keep it as a draft to change later, or
                    finalize it so it is ready to send.
                  </Text>
                </View>
                <View className="flex-row gap-item">
                  <Button
                    variant="tinted"
                    className="flex-1"
                    disabled={sending}
                    onPress={keepDraft}
                  >
                    Save as draft
                  </Button>
                  <Button className="flex-1" disabled={sending} onPress={next}>
                    {sending ? "Saving…" : submitLabel}
                  </Button>
                </View>
              </>
            ) : (
              <View className="flex-row gap-item">
                {index > 0 ? (
                  <Button
                    variant="tinted"
                    className="flex-1"
                    disabled={sending}
                    onPress={() => go(index - 1)}
                  >
                    Back
                  </Button>
                ) : null}
                <Button className="flex-[2]" disabled={sending} onPress={next}>
                  {sending ? "Saving…" : last ? submitLabel : "Next"}
                </Button>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </FormLookProvider>
  );
}
