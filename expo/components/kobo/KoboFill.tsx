import * as Crypto from "expo-crypto";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton, LoadProblem } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { readKoboForm, type KeptKoboForm } from "@/lib/blank-forms";
import { finalizeForm, readEntryBody, saveDraft, sendEntries, useEntries } from "@/lib/entries";
import { success, tick } from "@/lib/haptics";
import {
  addCopy,
  buildModel,
  initialAnswers,
  instanceName,
  KOBO_SECTION,
  plainLabel,
  problemOf,
  problemsIn,
  pruneChoices,
  removeCopy,
  reviewOf,
  screensOf,
  shown,
  unknownRules,
  valuesOf,
  type Answers,
  type Field,
  type Screen,
} from "@/lib/kobo/engine";
import { koboColors } from "@/lib/kobo/look";
import { dayOf } from "@/lib/kobo/xpath";
import { symbolProps } from "@/lib/symbols";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

import { KoboButton, KoboQuestion } from "./KoboQuestion";

/** When the form was opened, kept with the answers so a draft reopened later still says when it was started. */
const STARTED = "@start";

type Loaded = { form: KeptKoboForm; answers: Answers; step: number; fresh: boolean };

/**
 * Fills in a KoboToolbox form from the copy on this phone, the way KoboCollect does: one question or one group to
 * a screen, Back and Next along the bottom, repeats added copy by copy, and a last screen that saves the form as a
 * draft or finalizes it into Ready to send.
 */
export function KoboFill({ id, entry }: { id: string; entry?: string | undefined }) {
  const c = useThemeColors();
  const kobo = koboColors(useAppColorScheme());
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const entries = useEntries();
  const [entryId, setEntryId] = useState(() => entry || Crypto.randomUUID());
  const [loaded, setLoaded] = useState<Loaded | null | undefined | "unread">(undefined);
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [jump, setJump] = useState(false);
  const [finalized, setFinalized] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = useRef(false);
  const done = useRef(false);
  const latest = useRef<{ answers: Answers; index: number }>({ answers: {}, index: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    setLoaded(undefined);
    const form = await readKoboForm(id);
    if (!form) return setLoaded(null);
    try {
      const body = await readEntryBody(entryId);
      const start = body ? body.answers : { ...initialAnswers(buildModel(form)), [STARTED]: new Date().toISOString() };
      typed.current = !!body;
      done.current = false;
      setAnswers(start);
      setIndex(body?.step ?? 0);
      setErrors({});
      setLoaded({ form, answers: start, step: body?.step ?? 0, fresh: !body });
    } catch {
      // An unread draft must never open as an empty form and then be saved over.
      setLoaded("unread");
    }
  }, [id, entryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const form = loaded && loaded !== "unread" ? loaded.form : null;
  const model = useMemo(() => (form ? buildModel(form) : null), [form]);
  const screens = useMemo<Screen[]>(() => (model ? screensOf(model, answers) : []), [model, answers]);
  const at = Math.min(index, Math.max(0, screens.length - 1));
  const screen = screens[at];
  const unknown = useMemo(() => (form ? unknownRules(form).length : 0), [form]);
  const named = useMemo(() => (model ? instanceName(model, answers) : null), [model, answers]);

  const meta = useMemo(() => (form ? { id: entryId, kind: "kobo" as const, title: form.name, detail: named ?? KOBO_SECTION, formId: form.id, projectId: null } : null), [form, entryId, named]);

  const keep = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!meta || !typed.current || done.current) return true;
    const kept = await saveDraft(meta, { answers: latest.current.answers, step: latest.current.index });
    if (!kept) toast.show({ message: "This phone could not keep the draft. Free some space, then change an answer to save again." });
    return kept;
  }, [meta, toast]);
  const keepRef = useRef(keep);
  keepRef.current = keep;

  useEffect(() => {
    latest.current = { answers, index: at };
    if (!typed.current || done.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void keepRef.current(), 600);
  }, [answers, at]);

  // Leaving the form keeps what was typed, as a draft.
  useEffect(() => () => void keepRef.current(), []);

  const go = (next: number) => {
    setErrors({});
    setIndex(Math.max(0, Math.min(screens.length - 1, next)));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const change = (field: Field, value: unknown) => {
    if (!model) return;
    typed.current = true;
    setAnswers((before) => {
      const next = { ...before, [field.key]: value };
      const select = field.item.row.type === "select_one" || field.item.row.type === "select_multiple";
      return select ? pruneChoices(model, next, field.item.name) : next;
    });
    setErrors((before) => {
      if (!before[field.key]) return before;
      const rest = { ...before };
      delete rest[field.key];
      return rest;
    });
  };

  const next = () => {
    if (!model || !screen) return;
    if (screen.kind === "fields") {
      const found: Record<string, string> = {};
      for (const field of screen.fields) {
        const problem = problemOf(model, answers, field);
        if (problem) found[field.key] = problem;
      }
      if (Object.keys(found).length) {
        setErrors(found);
        return;
      }
    }
    go(at + 1);
  };

  /** Shows every answer that still has something wrong, starting at the first. True when there is none. */
  const check = (quiet = false): boolean => {
    if (!model) return false;
    const problems = problemsIn(model, answers, screens);
    const first = problems[0];
    if (!first) {
      if (!quiet) toast.show({ message: "No errors found" });
      return true;
    }
    setIndex(first.screen);
    setErrors(Object.fromEntries(problems.filter((problem) => problem.screen === first.screen).map((problem) => [problem.key, problem.problem])));
    scroll.current?.scrollTo({ y: 0, animated: false });
    toast.show({ message: problems.length === 1 ? "1 answer needs attention" : `${problems.length} answers need attention` });
    return false;
  };

  const saveAsDraft = async () => {
    typed.current = typed.current || Object.keys(answers).some((key) => key !== STARTED);
    const kept = await keep();
    if (!kept) return;
    done.current = true;
    router.back();
    if (typed.current) toast.show({ message: "Saved in Drafts" });
  };

  const finalizeNow = async () => {
    if (!model || !form || !meta || busy) return;
    if (!check(true)) return;
    setBusy(true);
    const started = typeof answers[STARTED] === "string" ? (answers[STARTED] as string) : new Date().toISOString();
    const { values, photos } = valuesOf(model, answers, { start: started, end: new Date().toISOString(), today: dayOf(new Date(started)) });
    if (timer.current) clearTimeout(timer.current);
    done.current = true;
    const kept = await finalizeForm(meta, { answers, step: 0, payload: { id: form.id, entryId, values, instanceName: named }, review: reviewOf(model, answers) }, photos);
    setBusy(false);
    if (!kept) {
      done.current = false;
      toast.show({ message: "This phone could not keep the form. Free some space and try again." });
      return;
    }
    success();
    setFinalized(true);
  };

  const sendNow = async () => {
    setSending(true);
    setSendProblem(null);
    const result = await sendEntries([entryId]);
    setSending(false);
    if (result.sent) success();
    else if (result.lapsed) {
      setSendProblem("Confirm your account to send. The form is kept in Ready to send.");
      router.push("/reconnect");
    } else if (result.refused) setSendProblem(entries.find((item) => item.id === entryId)?.refused ?? "KoboToolbox did not accept this form. The reason is shown in Ready to send.");
    else setSendProblem(result.failed ? "The form could not be passed to KoboToolbox just now. It is kept in Ready to send; try again later." : "There is no connection. The form is kept in Ready to send.");
  };

  const again = () => {
    setFinalized(false);
    setSendProblem(null);
    setEntryId(Crypto.randomUUID());
  };

  // The copy of a repeat this screen belongs to, when it is one the person added and so can take out again.
  const copy = useMemo(() => {
    if (!screen || screen.kind !== "fields") return null;
    const field = screen.fields[0];
    if (!field) return null;
    const repeat = [...field.item.folders].reverse().find((folder) => folder.kind === "repeat" && !folder.row.repeatCount);
    if (!repeat || !model) return null;
    const number = field.indices[repeat.name] ?? 1;
    const outer = { ...field.indices };
    delete outer[repeat.name];
    return { repeat, number, outer, label: plainLabel(model, answers, repeat.row.label, outer) || repeat.name };
  }, [screen, model, answers]);

  // The form's name keeps to one line and stops short of the buttons beside it, as KoboCollect's bar does.
  const { width } = useWindowDimensions();
  const title = (name: string) => () => (
    <Text numberOfLines={1} accessibilityRole="header" className="text-[18px] font-semibold" style={{ color: kobo.onBar, maxWidth: Math.max(120, Math.min(width, 640) - 176) }}>
      {name}
    </Text>
  );
  const header = { headerStyle: { backgroundColor: kobo.bar }, headerTintColor: kobo.onBar, headerTitleStyle: { color: kobo.onBar }, headerTitleAlign: "left" as const, headerLeft: ({ canGoBack }: { canGoBack?: boolean }) => (canGoBack && Platform.OS !== "web" ? null : <BackButton tint={kobo.onBar} />) };

  if (loaded === undefined) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Form", ...header }} />
        <ListSkeleton rows={5} />
      </View>
    );
  }
  if (loaded === "unread") {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Form", ...header }} />
        <LoadProblem what="The answers kept for this form" onRetry={() => void load()} />
      </View>
    );
  }
  if (!form || !model || !screen) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: "Form", ...header }} />
        <EmptyState systemImage="square.and.arrow.down" title="This form is not on this phone" description="Download it while you have a connection, then it opens here any time." action={{ label: "Download form", onPress: () => router.replace("/forms/download") }} />
      </View>
    );
  }

  if (finalized) {
    const sent = entries.find((item) => item.id === entryId)?.status === "sent";
    return (
      <View className="flex-1 bg-background px-margin" style={{ paddingBottom: insets.bottom + 20 }}>
        <Stack.Screen options={{ title: form.name, headerTitle: title(form.name), headerRight: () => null, ...header }} />
        <View className="flex-1 items-center justify-center gap-inset">
          <SymbolView {...(sent ? symbolProps("checkmark.circle.fill") : symbolProps("tray.full.fill", { android: "inbox" }))} size={72} tintColor={kobo.accent} />
          <Text accessibilityRole="header" className="text-center text-[28px] font-bold leading-[34px]">
            {sent ? "Sent" : "Ready to send"}
          </Text>
          <Text className="text-center text-[17px]">{named ?? form.name}</Text>
          <Text accessibilityLiveRegion="polite" className={sendProblem ? "text-center text-[15px] text-destructive" : "text-center text-[15px] text-muted-foreground"}>
            {sent ? "KoboToolbox has this form, and the Checklist Dashboard has been told." : (sendProblem ?? "It is kept on this phone. Send it now, or later from Ready to send when you have a connection.")}
          </Text>
        </View>
        <View className="gap-item">
          {sent ? null : <KoboButton label={sending ? "Sending…" : "Send now"} kobo={kobo} disabled={sending} onPress={() => void sendNow()} />}
          <KoboButton label="Fill in another" outline={!sent} kobo={kobo} disabled={sending} onPress={again} />
          <KoboButton label="Done" outline kobo={kobo} disabled={sending} onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const places = screens.flatMap((item, position) => (item.kind === "fields" ? [{ item, position }] : []));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}>
      <Stack.Screen options={{ title: form.name, headerTitle: title(form.name), ...header }} />
      <HeaderActions
        tint={kobo.onBar}
        actions={[
          { icon: "list.bullet", label: "Go to question", onPress: () => setJump(true) },
          {
            icon: "ellipsis.circle",
            label: "More",
            menu: [
              { label: "Check for errors", icon: "checklist", onPress: () => check() },
              { label: "Save as draft", icon: "square.and.arrow.down", onPress: () => void saveAsDraft() },
              ...(copy
                ? [
                    {
                      label: `Remove this ${copy.label}`,
                      icon: "trash" as const,
                      destructive: true,
                      onPress: () => {
                        typed.current = true;
                        setErrors({});
                        setAnswers((before) => removeCopy(before, copy.repeat, copy.outer, copy.number));
                        toast.show({ message: `${copy.label} ${copy.number} removed` });
                      },
                    },
                  ]
                : []),
            ],
          },
        ]}
      />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 32, width: "100%", maxWidth: 640, alignSelf: "center", flexGrow: 1 }}>
        {screen.kind === "fields" ? (
          <View className="gap-group">
            {at === 0 && unknown ? (
              <Text className="rounded-control bg-accent px-inset py-item text-[14px] text-accent-foreground">
                {unknown === 1 ? "This form has 1 rule" : `This form has ${unknown} rules`} this app cannot work out. The questions they govern are always shown, and their answers are not checked here.
              </Text>
            ) : null}
            {screen.crumbs.length ? (
              <Text accessibilityRole="header" className="text-[14px] text-muted-foreground" testID="kobo-crumbs">
                {screen.crumbs.join(" > ")}
              </Text>
            ) : null}
            {screen.fields.map((field) => (
              <KoboQuestion key={field.key} model={model} answers={answers} field={field} problem={errors[field.key] ?? null} kobo={kobo} onChange={(value) => change(field, value)} />
            ))}
          </View>
        ) : screen.kind === "add" ? (
          <View className="flex-1 justify-center">
            <View className="gap-inset rounded-[12px] border border-border bg-card p-margin">
              {screen.crumbs.length ? <Text className="text-[14px] text-muted-foreground">{screen.crumbs.join(" > ")}</Text> : null}
              <Text accessibilityRole="header" className="text-[21px] font-semibold leading-[28px]">
                {screen.count ? `Add another “${screen.label}”?` : `Add “${screen.label}”?`}
              </Text>
              <Text className="text-[16px] leading-[22px] text-muted-foreground">
                {screen.count ? `${screen.count} added so far. Add a new “${screen.label}” group, or carry on with the rest of the form.` : `Add a new “${screen.label}” group, or carry on without one.`}
              </Text>
              <View className="flex-row flex-wrap justify-end gap-item">
                <KoboButton label="Do not add" outline kobo={kobo} onPress={() => go(at + 1)} />
                <KoboButton
                  label="Add"
                  icon="plus"
                  kobo={kobo}
                  onPress={() => {
                    tick();
                    typed.current = true;
                    setErrors({});
                    // The new copy's first screen takes this one's place; the question to add another follows it.
                    setAnswers((before) => addCopy(before, screen.repeat, screen.indices));
                    scroll.current?.scrollTo({ y: 0, animated: false });
                  }}
                />
              </View>
            </View>
          </View>
        ) : (
          <View className="flex-1 justify-center gap-inset">
            <Text accessibilityRole="header" className="text-center text-[22px] font-semibold leading-[30px]">
              You are at the end of {form.name}.
            </Text>
            {named ? <Text className="text-center text-[16px] text-muted-foreground">{named}</Text> : null}
            <Text className="text-center text-[15px] leading-[21px] text-muted-foreground">Save it as a draft to change it later, or finalize it to put it in Ready to send.</Text>
            <View className="gap-item pt-item">
              <KoboButton label="Save as draft" outline icon="square.and.pencil" kobo={kobo} disabled={busy} onPress={() => void saveAsDraft()} />
              <KoboButton label={busy ? "Finalizing…" : "Finalize"} icon="checkmark" kobo={kobo} disabled={busy} onPress={() => void finalizeNow()} />
            </View>
          </View>
        )}
      </ScrollView>
      <View className="flex-row items-center justify-between border-t-hairline border-border bg-background px-item" style={{ paddingBottom: insets.bottom + 6, paddingTop: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={at === 0} onPress={() => go(at - 1)} className="min-h-[48px] min-w-[96px] flex-row items-center gap-stack px-item active:opacity-60" style={{ opacity: at === 0 ? 0 : 1 }}>
          <SymbolView {...symbolProps("chevron.left")} size={20} tintColor={kobo.accent} />
          <Text className="text-[15px] font-semibold uppercase" style={{ color: kobo.accent, letterSpacing: 0.4 }}>Back</Text>
        </Pressable>
        <Text className="text-[13px] text-muted-foreground" accessibilityLabel={`Screen ${at + 1} of ${screens.length}`}>
          {at + 1} / {screens.length}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next" disabled={screen.kind === "end"} onPress={next} className="min-h-[48px] min-w-[96px] flex-row items-center justify-end gap-stack px-item active:opacity-60" style={{ opacity: screen.kind === "end" ? 0 : 1 }}>
          <Text className="text-[15px] font-semibold uppercase" style={{ color: kobo.accent, letterSpacing: 0.4 }}>Next</Text>
          <SymbolView {...symbolProps("chevron.right")} size={20} tintColor={kobo.accent} />
        </Pressable>
      </View>

      <Modal visible={jump} animationType="slide" onRequestClose={() => setJump(false)}>
        <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
          <View className="flex-row items-center justify-between px-margin py-item" style={{ backgroundColor: kobo.bar, marginTop: -insets.top, paddingTop: insets.top + 12 }}>
            <Text accessibilityRole="header" className="flex-1 text-[19px] font-semibold" style={{ color: kobo.onBar }}>
              Go to question
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setJump(false)} className="min-h-[44px] min-w-[64px] items-end justify-center active:opacity-60">
              <Text className="text-[15px] font-semibold uppercase" style={{ color: kobo.onBar }}>Close</Text>
            </Pressable>
          </View>
          <FlatList
            data={places}
            keyExtractor={(place) => place.item.key}
            contentContainerStyle={{ paddingBottom: insets.bottom + 24, width: "100%", maxWidth: 640, alignSelf: "center" }}
            renderItem={({ item: place }) => {
              if (place.item.kind !== "fields") return null;
              const wrong = place.item.fields.some((field) => problemOf(model, answers, field));
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setJump(false);
                    go(place.position);
                  }}
                  className={place.position === at ? "gap-inline border-b-hairline border-border bg-muted px-margin py-item active:opacity-70" : "gap-inline border-b-hairline border-border px-margin py-item active:bg-muted"}
                >
                  {place.item.crumbs.length ? <Text className="text-[13px] text-muted-foreground">{place.item.crumbs.join(" > ")}</Text> : null}
                  {place.item.fields
                    .filter((field) => field.item.row.type !== "note")
                    .map((field) => (
                      <View key={field.key} className="gap-[2px]">
                        <Text className="text-[16px]">{plainLabel(model, answers, field.item.row.label, field.indices) || field.item.name}</Text>
                        <Text className="text-[14px]" style={{ color: shown(model, field.item, answers[field.key]) ? kobo.accent : c.mutedForeground }}>
                          {shown(model, field.item, answers[field.key]) ?? "Not answered"}
                        </Text>
                      </View>
                    ))}
                  {wrong ? <Text className="text-[13px] font-semibold text-destructive">Needs attention</Text> : null}
                </Pressable>
              );
            }}
            ListFooterComponent={
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setJump(false);
                  go(screens.length - 1);
                }}
                className="min-h-[52px] justify-center px-margin active:bg-muted"
              >
                <Text className="text-[16px] font-semibold" style={{ color: kobo.accent }}>Go to end</Text>
              </Pressable>
            }
          />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
