import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { today } from "@/lib/dates";
import {
  answerKey,
  isEmpty,
  optionsFor,
  problemsIn,
  referenceMap,
  visibleGroups,
  visibleQuestions,
  type FormGroup,
  type FormQuestion,
  type KeyBy,
} from "@/lib/forms/logic";
import type { Responses } from "@/lib/forms/skipLogic";
import { readJson, removeKey, writeJson } from "@/lib/storage";

import { QuestionField } from "./QuestionField";

export interface Draft {
  answers: Responses;
  step: number;
}

/** Where unfinished answers are kept. Forms keep them as an entry in Drafts; other screens under a plain key. */
export interface DraftStore {
  load: () => Promise<Draft | null>;
  save: (draft: Draft) => void | Promise<unknown>;
  /** Called once the answers have been handed over, when a plain draft is no longer needed. */
  clear: () => void | Promise<unknown>;
}

function keyedStore(draftKey: string): DraftStore {
  return {
    load: () => readJson<Draft>(`draft:${draftKey}`),
    save: (draft) => writeJson(`draft:${draftKey}`, draft),
    clear: () => removeKey(`draft:${draftKey}`),
  };
}

interface Props {
  groups: FormGroup[];
  keyBy: KeyBy;
  /** Where the unfinished answers are kept on the phone, so leaving midway loses nothing. */
  draftKey: string;
  /** Replaces the plain key above. Give a stable object: a new one reloads the answers. */
  store?: DraftStore;
  submitLabel: string;
  /** Told the first time the person changes an answer. */
  onTouch?: () => void;
  /** Offers "Save as draft" beside the last button; called once the answers are stored, to leave the form. */
  onSaveDraft?: () => void;
  /** Sends the finished answers. Resolves with a problem to show, or null when it is done. */
  onSubmit: (answers: Responses) => Promise<string | null>;
}

/** One section per screen, with Back and Next in thumb reach, and a draft saved as the person types. */
export function StepForm({ groups, keyBy, draftKey, store: givenStore, submitLabel, onTouch, onSaveDraft, onSubmit }: Props) {
  const keyed = useMemo(() => keyedStore(draftKey), [draftKey]);
  const store = givenStore ?? keyed;
  const insets = useSafeAreaInsets();
  const [answers, setAnswers] = useState<Responses>({});
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const list = useRef<FlatList<FormQuestion>>(null);
  const touched = useRef(false);

  const map = useMemo(() => referenceMap(groups, keyBy), [groups, keyBy]);
  const keyOfId = useCallback((id: string) => map[id] ?? id, [map]);

  // The saved draft comes back first; dates that default to today are filled where nothing was answered.
  useEffect(() => {
    let live = true;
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
    });
    return () => {
      live = false;
    };
  }, [store, groups, keyBy]);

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
  useEffect(
    () => () => {
      if (latest.current && !finished.current) void store.save(latest.current);
    },
    [store],
  );

  const shownGroups = useMemo(() => visibleGroups(groups, answers, map), [groups, answers, map]);
  const index = Math.min(step, Math.max(0, shownGroups.length - 1));
  const group = shownGroups[index];
  const questions = useMemo(() => (group ? visibleQuestions(group, answers, map) : []), [group, answers, map]);
  const problems = useMemo(() => (group ? problemsIn(group, answers, map, keyBy) : {}), [group, answers, map, keyBy]);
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
              if (child.cascadeParentId !== parentId || cleared.has(child.id)) continue;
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

  const next = async () => {
    if (Object.keys(problems).length) {
      setShowProblems(true);
      return;
    }
    if (!last) {
      go(index + 1);
      return;
    }
    // Before sending, an earlier section with something missing is opened rather than sent incomplete.
    const firstBad = shownGroups.findIndex((g) => Object.keys(problemsIn(g, answers, map, keyBy)).length > 0);
    if (firstBad >= 0) {
      setStep(firstBad);
      setShowProblems(true);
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
    await store.save(draft);
    setSending(false);
    onSaveDraft?.();
  };

  if (!ready || !group) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator />
      </View>
    );
  }

  const missing = Object.keys(problems).length;
  const barHeight = 44 + 12 + 12 + insets.bottom + (last && onSaveDraft ? 56 : 0);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <FlatList
          ref={list}
          data={questions}
          keyExtractor={(question) => question.id}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={false}
          initialNumToRender={30}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: barHeight + 32, gap: 32, width: "100%", maxWidth: 640, alignSelf: "center" }}
          ListHeaderComponent={
            <View className="gap-stack">
              <View className="flex-row items-center gap-item">
                <View className="h-[6px] flex-1 overflow-hidden rounded-control bg-muted">
                  <View className="h-[6px] rounded-control bg-primary" style={{ width: `${((index + 1) / shownGroups.length) * 100}%` }} />
                </View>
                <Text className="text-[13px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {index + 1} of {shownGroups.length}
                </Text>
              </View>
              <Text accessibilityRole="header" className="text-[22px] font-bold leading-[28px]">
                {group.label}
              </Text>
            </View>
          }
          ListEmptyComponent={<Text className="text-[15px] text-muted-foreground">Nothing to answer in this section.</Text>}
          renderItem={({ item }) => {
            const key = answerKey(item, keyBy);
            return (
              <QuestionField
                question={item}
                options={optionsFor(item, answers, keyOfId)}
                value={answers[key]}
                onChange={(value) => setAnswer(item, value)}
                problem={showProblems ? problems[key] : undefined}
              />
            );
          }}
        />
        <View
          className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {showProblems && missing ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {missing === 1 ? "1 answer in this section needs attention." : `${missing} answers in this section need attention.`}
            </Text>
          ) : null}
          {sendProblem ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] text-destructive">
              {sendProblem}
            </Text>
          ) : null}
          {last && onSaveDraft ? (
            <>
              <View className="flex-row items-center gap-item">
                {index > 0 ? (
                  <Button variant="ghost" disabled={sending} onPress={() => go(index - 1)}>
                    Back
                  </Button>
                ) : null}
                <Text className="flex-1 text-[13px] text-muted-foreground">End of the form. Keep it as a draft to change later, or finalize it so it is ready to send.</Text>
              </View>
              <View className="flex-row gap-item">
                <Button variant="tinted" className="flex-1" disabled={sending} onPress={keepDraft}>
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
                <Button variant="tinted" className="flex-1" disabled={sending} onPress={() => go(index - 1)}>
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
  );
}
