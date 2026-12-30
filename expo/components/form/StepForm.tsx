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
  answersToSend,
  isEmpty,
  optionsFor,
  placeFor,
  problemsIn,
  referenceMap,
  visibleGroups,
  visibleQuestions,
  type FormGroup,
  type FormQuestion,
  plainText,
  type KeyBy,
} from "@/lib/forms/logic";
import { applyClears, applyDerived, derivedValue, initialAnswers } from "@/lib/forms/derive";
import { armsHeld, cellOwners, hasSides, pageOfGroup, pagesOf, sectionsFor, sideOf, type FormDesign } from "@/lib/forms/design";
import type { FormTheme } from "@/lib/forms/look";
import { errorsIn, overviewOf } from "@/lib/forms/overview";
import type { FormAssist } from "@/lib/microplan-places";
import { usePlaces } from "@/lib/places";
import { linkPlaces } from "@/lib/places-core";
import type { Responses } from "@/lib/forms/skipLogic";
import { symbolProps } from "@/lib/symbols";
import { readStored, removeKey, writeJson } from "@/lib/storage";
import { useThemeColors } from "@/lib/theme";
import { Image } from "expo-image";

import { lastItemOf, numbered, repeatKey, withRepeats, type Repeat } from "@/lib/forms/repeats";
import { ArmSwitch, FormBand, pictureOf, SectionHead, type WidgetContext } from "./design";
import { FormLookProvider, useLookFor } from "./look";
import { QuestionField } from "./QuestionField";

/** One line of the screen: a section's heading (no question), or a question of that section. */
interface Row {
  key: string;
  group: FormGroup;
  question: FormQuestion | null;
  first: boolean;
  last: boolean;
  /** The switch between two sets of figures, drawn ahead of their sections. */
  arms?: boolean;
  /** The buttons that add one more item of a repeated section, or take the last one off. */
  repeat?: { repeat: Repeat; count: number };
}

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
  /** The form's own page from its web filler: header band, steps, section headings. Without one, a section a screen. */
  design?: FormDesign | null | undefined;
  /** Filled with the form's tools, for the header of the screen around it. */
  tools?: RefObject<StepFormTools | null>;
  /** A rule beyond the questions' own, run by a check for errors once they all pass. */
  extraCheck?: (answers: Responses) => string | null;
  /** Lists that depend on the answers (a ward's facilities), for answers drawn as "search or add". */
  assist?: FormAssist | undefined;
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
  design: givenDesign,
  tools,
  extraCheck,
  assist,
  onTouch,
  onSaveDraft,
  onSubmit,
}: Props) {
  // State, LGA and Ward questions get their lists from the national registry kept on this phone.
  const places = usePlaces();
  const base = useMemo(() => linkPlaces(given, places), [given, places]);
  const [answers, setAnswers] = useState<Responses>({});
  // A section asked once per item (the patients of a report) is repeated as many times as its count says.
  const grownKey = repeatKey(givenDesign, answers);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the sections change only when a count does
  const grown = useMemo(() => withRepeats(base, givenDesign, answers), [base, givenDesign, grownKey]);
  const groups = grown.groups;
  const design = grown.design;
  const look = useLookFor(theme);
  const keyed = useMemo(() => keyedStore(draftKey), [draftKey]);
  const store = givenStore ?? keyed;
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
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
  const list = useRef<FlatList<Row>>(null);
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
      for (const group of base) {
        for (const q of group.questions) {
          const key = answerKey(q, keyBy);
          if (q.defaultToday && isEmpty(start[key])) start[key] = today();
        }
      }
      // A new entry starts with what the web form starts with (this year, the usual campaign).
      if (draft === null) Object.assign(start, initialAnswers(base, start, keyBy));
      setAnswers(start);
      setStep(draft?.step ?? 0);
      setReady(true);
    }, () => live && setUnread(true));
    return () => {
      live = false;
    };
  }, [store, base, keyBy, attempt]);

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
  // A form drawn as its web version shows the web's steps, each with one or more sections.
  const pages = useMemo(() => pagesOf(shownGroups, design), [shownGroups, design]);
  const index = Math.min(step, Math.max(0, pages.length - 1));
  const page = pages[index];
  // The section to open once it exists: an item just added to a repeated section.
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted.current) return;
    const at = pages.findIndex((item) => item.groups.some((group) => group.id === wanted.current));
    if (at < 0) return;
    wanted.current = null;
    setStep(at);
    setShowProblems(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [pages]);
  const owners = useMemo(() => cellOwners(groups), [groups]);
  // A form with two sets of figures (facility and outreach) shows one set at a time, picked on each of their steps.
  const arms = design?.arms ?? null;
  // Totals use only reportable answers; hidden outreach figures remain in the draft for re-enabling.
  const figureAnswers = useMemo(() => arms ? answersToSend(groups, answers, keyBy) : answers, [arms, groups, answers, keyBy]);
  const [side, setSide] = useState<string | null>(null);
  const held = armsHeld(arms, answers, keyOfId);
  const open = arms ? (held ? (side ?? arms.sides[0]?.key ?? null) : (arms.sides[0]?.key ?? null)) : null;
  const armGroup = useMemo(() => (arms ? (groups.find((group) => group.id === arms.group) ?? null) : null), [groups, arms]);
  const sided = hasSides(page?.groups ?? [], arms);
  // What this screen answers: its sections, and with the switch on it the switch's own questions.
  const pageGroups = useMemo(() => {
    const own = page?.groups ?? [];
    return sided && armGroup && !own.includes(armGroup) ? [armGroup, ...own] : own;
  }, [page, sided, armGroup]);
  const rows = useMemo(() => {
    const out: Row[] = [];
    const first = page?.groups[0];
    if (sided && armGroup && first) out.push({ key: "arms", group: first, question: null, first: false, last: false, arms: true });
    for (const group of sectionsFor(page?.groups ?? [], arms, held, open)) {
      // Boxes drawn inside a table are not listed again below it.
      const shown = visibleQuestions(group, answers, map).filter((question) => !design || !owners.has(question.id));
      if (design) out.push({ key: `section:${group.id}`, group, question: null, first: false, last: shown.length === 0 });
      shown.forEach((question, at) => out.push({ key: question.id, group, question, first: at === 0, last: at === shown.length - 1 }));
      const item = lastItemOf(design, group.id, answers);
      if (item) out.push({ key: `repeat:${item.repeat.count}`, group, question: null, first: false, last: false, repeat: item });
    }
    return out;
  }, [page, answers, map, design, owners, arms, held, open, sided, armGroup]);
  const questions = useMemo(() => rows.flatMap((row) => (row.question ? [row.question] : [])), [rows]);
  const problems = useMemo(() => {
    const all: Record<string, string> = {};
    for (const group of pageGroups) Object.assign(all, problemsIn(group, answers, map, keyBy));
    return all;
  }, [pageGroups, answers, map, keyBy]);
  const last = index >= pages.length - 1;
  // Every question that shows on this screen, boxes included, by id.
  const onScreen = useMemo(() => {
    const all = new Map<string, FormQuestion>();
    for (const group of pageGroups) for (const question of visibleQuestions(group, answers, map)) all.set(question.id, question);
    return all;
  }, [pageGroups, answers, map]);
  /** The section a question is asked in. */
  const groupOf = useMemo(() => new Map(groups.flatMap((group) => group.questions.map((question) => [question.id, group.id] as const))), [groups]);
  /** The row a question is drawn in: its own, or the table that holds its box. */
  const rowOf = useCallback(
    (questionId: string) => (arms && groupOf.get(questionId) === arms.group ? rows.findIndex((row) => row.arms) : rows.findIndex((row) => row.question?.id === (design ? (owners.get(questionId) ?? questionId) : questionId))),
    [rows, owners, design, arms, groupOf],
  );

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
        // What the web form empties with it, then what it works out itself: totals and distances.
        if (previous[answerKey(question, keyBy)] !== value) applyClears(question, groups, next, keyBy);
        return applyDerived(groups, next, map, keyBy);
      });
    },
    [groups, keyBy, onTouch, map],
  );

  // Lists that depend on the answers are fetched as the answers call for them.
  useEffect(() => {
    if (ready) assist?.watch(answers);
  }, [assist, answers, ready]);

  const go = (to: number) => {
    setStep(to);
    setShowProblems(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  // Brings the first answer with a problem into view, as the web form does.
  const showFirstProblem = () => {
    const bad = [...onScreen.values()].find((question) => problems[answerKey(question, keyBy)]);
    // A problem among the other set's figures opens that set first.
    const its = bad ? sideOf(arms, groupOf.get(bad.id) ?? "") : null;
    if (bad && held && its && its !== open) {
      pending.current = bad.id;
      setSide(its);
      return;
    }
    const first = bad ? rowOf(bad.id) : -1;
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

  /** The screen a section of the overview is on. */
  const pageAt = (section: number) => pageOfGroup(pages, shownGroups[section]?.id ?? "");
  const jump = (to: number, questionId: string | null, section?: number) => {
    const its = section === undefined ? null : sideOf(arms, shownGroups[section]?.id ?? "");
    if (its) setSide(its);
    pending.current = questionId;
    setOverview(false);
    setStep(to);
    if (!questionId) list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  useEffect(() => {
    if (overview || !pending.current) return;
    const at = rowOf(pending.current);
    pending.current = null;
    if (at < 0) return;
    const timer = setTimeout(
      () => list.current?.scrollToIndex({ index: at, animated: false, viewPosition: 0, viewOffset: 12 }),
      80,
    );
    return () => clearTimeout(timer);
  }, [overview, rowOf]);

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
      jump(pageAt(found.first.section), found.first.question, found.first.section);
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
    const firstBad = pages.findIndex((p) => p.groups.some((g) => Object.keys(problemsIn(g, answers, map, keyBy)).length > 0));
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

  if (!ready || !page) {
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
                onPress={() => jump(pageAt(section.index), null, section.index)}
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
                  onPress={() => jump(pageAt(section.index), item.id, section.index)}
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
            <Button className="flex-1" onPress={() => jump(Math.max(0, pages.length - 1), null)}>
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
  const widgets: WidgetContext = {
    answers: figureAnswers,
    keyOf: keyOfId,
    cell: (id) => onScreen.get(id),
    onCell: setAnswer,
    problem: (id) => (showProblems ? problems[keyOfId(id)] : undefined),
  };
  const watermark = pictureOf(design?.watermark);
  const nextColor = last ? design?.finishColor : design?.nextColor;
  const nextStyle = nextColor ? { backgroundColor: nextColor } : undefined;

  return (
    <FormLookProvider look={look}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
      >
        <View className="flex-1 bg-background">
          {watermark ? <Image source={watermark} contentFit="cover" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.08 }} accessible={false} /> : null}
          <FlatList
            ref={list}
            data={rows}
            keyExtractor={(row) => row.key}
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
              paddingHorizontal: design ? 0 : 20,
              paddingTop: design ? 0 : 16,
              paddingBottom: barHeight + 32,
              gap: design ? 0 : look.gap,
              width: "100%",
              maxWidth: design ? undefined : 640,
              alignSelf: "center",
            }}
            ListHeaderComponent={
              design ? (
                <FormBand design={design} pages={pages} index={index} onGo={go} />
              ) : (
              <View className="gap-stack pb-stack">
                <View className="flex-row items-center gap-item">
                  <View className="h-[6px] flex-1 overflow-hidden rounded-control bg-muted">
                    <View
                      className="h-[6px] rounded-control bg-primary"
                      style={{
                        width: `${((index + 1) / pages.length) * 100}%`,
                      }}
                    />
                  </View>
                  <Text
                    className="text-[13px] text-muted-foreground"
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {index + 1} of {pages.length}
                  </Text>
                </View>
                <Text
                  accessibilityRole="header"
                  className="text-[22px] font-bold leading-[28px]"
                >
                  {page.label}
                </Text>
              </View>
              )
            }
            ListEmptyComponent={
              <Text className="text-[15px] text-muted-foreground">
                Nothing to answer in this section.
              </Text>
            }
            renderItem={({ item: row }) => {
              const item = row.question;
              const section = row.group.design;
              // A section the web draws as one card: its heading and its questions share one surface.
              const carded = !!design && !!section;
              const strip = section?.style === "badge";
              const frame = { width: "100%" as const, maxWidth: 640, alignSelf: "center" as const, paddingHorizontal: 16 };
              const radius = look.radius ?? 16;
              const edge = { borderColor: look.colors?.border ?? c.border, borderLeftWidth: 1, borderRightWidth: 1, paddingHorizontal: 16 };
              const top = { borderTopWidth: 1, borderTopLeftRadius: radius, borderTopRightRadius: radius, paddingTop: 16 };
              const bottom = { borderBottomWidth: 1, borderBottomLeftRadius: radius, borderBottomRightRadius: radius, paddingBottom: 16 };
              if (row.arms && arms && armGroup) {
                const pick = armGroup.questions.find((question) => question.id === arms.question);
                const detail = (arms.detail ? onScreen.get(arms.detail) : undefined) ?? null;
                return (
                  <View style={[frame, { paddingTop: 16 }]}>
                    <ArmSwitch
                      arms={arms}
                      held={held}
                      open={open}
                      answers={answers}
                      keyOf={keyOfId}
                      onHeld={(on) => {
                        // Turning the second set off keeps its figures on the phone; they are not sent while it is off.
                        if (pick) setAnswer(pick, on ? (arms.on ?? "yes") : (arms.off ?? "no"));
                        setSide(on ? (arms.sides[1]?.key ?? null) : null);
                      }}
                      onOpen={setSide}
                      detail={detail}
                      onDetail={(text) => detail && setAnswer(detail, text)}
                      problem={showProblems && detail ? problems[answerKey(detail, keyBy)] : undefined}
                    />
                  </View>
                );
              }
              if (row.repeat) {
                const { repeat, count } = row.repeat;
                const counter = groups.flatMap((group) => group.questions).find((question) => question.id === repeat.count);
                if (!counter) return null;
                return (
                  <View style={[frame, { paddingTop: 12 }]}>
                    <View className="flex-row flex-wrap gap-item">
                      {count < repeat.max ? (
                        <Button
                          variant="tinted"
                          onPress={() => {
                            // The new item's screen opens once its section exists.
                            wanted.current = numbered(repeat.template.id, count + 1);
                            setAnswer(counter, String(count + 1));
                          }}
                        >
                          {repeat.add}
                        </Button>
                      ) : null}
                      {count > (repeat.min ?? 1) ? (
                        <Button
                          variant="ghost"
                          onPress={() => {
                            // Its answers stay on the phone: adding it again brings them back.
                            setAnswer(counter, String(count - 1));
                            go(Math.max(0, index - 1));
                            toast.show({ message: `${numbered(repeat.remove, count)}: done. Add it again to bring its answers back.` });
                          }}
                        >
                          {numbered(repeat.remove, count)}
                        </Button>
                      ) : null}
                    </View>
                    {count >= repeat.max ? <Text className="pt-item text-[14px] text-muted-foreground">One report carries up to {repeat.max}. Send any others in a correction of this report.</Text> : null}
                  </View>
                );
              }
              if (!item) {
                if (!design) return null;
                return (
                  <View style={[frame, { paddingTop: 16 }]}>
                    {carded && !strip && pictureOf(section?.image) ? (
                      // An illustrated heading reaches the card's edges; the questions follow inside it.
                      <View className="overflow-hidden bg-card" style={[{ borderColor: edge.borderColor, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: 1, borderTopLeftRadius: radius, borderTopRightRadius: radius }, row.last ? { borderBottomWidth: 1, borderBottomLeftRadius: radius, borderBottomRightRadius: radius } : null]}>
                        <SectionHead group={row.group} design={section} answers={answers} keyOf={keyOfId} />
                        {row.last ? <Text className="px-inset pb-inset text-[14px] text-muted-foreground">Nothing to answer in this section.</Text> : null}
                      </View>
                    ) : carded && !strip ? (
                      <View className="bg-card" style={[edge, top, row.last ? bottom : { paddingBottom: 4 }]}>
                        <SectionHead group={row.group} design={section} answers={answers} keyOf={keyOfId} />
                        {row.last ? <Text className="pt-item text-[14px] text-muted-foreground">Nothing to answer in this section.</Text> : null}
                      </View>
                    ) : carded ? (
                      <SectionHead group={row.group} design={section} answers={answers} keyOf={keyOfId} />
                    ) : (page.groups.length > 1 || plainText(row.group.label) !== page.label) ? (
                      <Text accessibilityRole="header" className="text-[13px] font-bold uppercase text-muted-foreground" style={{ letterSpacing: 0.5 }}>
                        {plainText(row.group.label)}
                      </Text>
                    ) : null}
                  </View>
                );
              }
              const key = answerKey(item, keyBy);
              const place = placeFor(item, answers, keyOfId, places);
              // The count of a repeated section is not typed: items are added one at a time, as the web's "Add" button.
              const adds = design && item.appearance === "adder" ? (design.repeats ?? []).find((repeat) => repeat.count === item.id) : undefined;
              const added = adds ? Math.min(Math.max(0, Math.floor(Number(answers[key] ?? 0)) || 0), adds.max) : 0;
              const fills = item.fills ? groups.flatMap((group) => group.questions).find((question) => question.id === item.fills) : undefined;
              const field = adds ? (
                <View className="gap-item">
                  <Text className={added ? "text-[15px] font-semibold" : "rounded-control border border-dashed border-border p-inset text-[14px] text-muted-foreground"}>
                    {added ? `${added} added. Each has a screen of its own after this one.` : `None added yet. ${plainText(item.hint ?? "")}.`}
                  </Text>
                  {added < adds.max ? (
                    <View className="flex-row">
                      <Button
                        variant="tinted"
                        onPress={() => {
                          // The new item's screen opens once its section exists.
                          wanted.current = numbered(adds.template.id, added + 1);
                          setAnswer(item, String(added + 1));
                        }}
                      >
                        {adds.add}
                      </Button>
                    </View>
                  ) : null}
                </View>
              ) : (
                <QuestionField
                  question={item}
                  options={place ? place.options : optionsFor(item, answers, keyOfId)}
                  placeWaiting={place?.waiting}
                  value={answers[key]}
                  onChange={(value) => setAnswer(item, value)}
                  problem={showProblems ? problems[key] : undefined}
                  number={design ? undefined : numbers.get(item.id)}
                  designed={!!design}
                  widgets={design ? widgets : undefined}
                  derived={item.derive ? derivedValue(item, groups, answers, map, keyBy) : undefined}
                  suggestions={item.appearance === "combo" ? (assist?.options(item) ?? item.options.map((option) => ({ label: option.label, value: option.value }))) : undefined}
                  onPick={(picked) => {
                    setAnswer(item, picked.value);
                    // A name the list has a place for brings its position with it, as the web form does.
                    if (fills && picked.lat != null && picked.lng != null) setAnswer(fills, { lat: picked.lat, lng: picked.lng, accuracy: null, source: "grid3" });
                  }}
                />
              );
              if (!design) return field;
              if (carded) {
                return (
                  <View style={[frame, strip && row.first ? { paddingTop: 12 } : null]}>
                    <View className="bg-card" style={[edge, { paddingTop: 12 }, strip && row.first ? top : null, row.last ? bottom : { paddingBottom: 4 }]}>
                      {field}
                    </View>
                  </View>
                );
              }
              // A section the web leaves open: tables and totals stand alone, a plain question gets its own card.
              return (
                <View style={[frame, { paddingTop: 12 }]}>
                  {item.widget || item.type === "note" ? field : <View className="rounded-[16px] border border-border bg-card p-inset">{field}</View>}
                </View>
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
                  <Button className="flex-1" disabled={sending} onPress={next} style={nextStyle}>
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
                <Button className="flex-[2]" disabled={sending} onPress={next} style={nextStyle}>
                  {sending ? "Saving…" : last ? submitLabel : (design?.nextLabel ?? "Next")}
                </Button>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </FormLookProvider>
  );
}
