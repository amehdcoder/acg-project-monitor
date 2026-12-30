import * as Crypto from "expo-crypto";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { useLookFor } from "@/components/form/look";
import { KoboFill } from "@/components/kobo/KoboFill";
import { StepForm, type DraftStore, type StepFormTools } from "@/components/form/StepForm";
import { SubmittedScreen } from "@/components/form/submitted";
import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import type { GetFormOutput } from "@/lib/api.gen";
import { readBlankForm } from "@/lib/blank-forms";
import { finalizeForm, readEntryBody, saveDraft, sendEntries, useEntries } from "@/lib/entries";
import { answersToSend } from "@/lib/forms/logic";
import { reviewOf } from "@/lib/forms/overview";
import { withRepeats } from "@/lib/forms/repeats";
import type { Responses } from "@/lib/forms/skipLogic";
import { success } from "@/lib/haptics";
import { isKoboId } from "@/lib/kobo/engine";
import { capturePosition, type Position } from "@/lib/location";
import { isMicroplanId, microplanProblem } from "@/lib/microplan-core";
import { useMicroplanAssist } from "@/lib/microplan-places";
import { isSpecialId, localPhotosIn } from "@/lib/special-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

function isPosition(value: unknown): value is Position {
  return !!value && typeof value === "object" && typeof (value as Position).lat === "number" && typeof (value as Position).lng === "number";
}

/** Fills in one form from the copy on this phone. Leaving keeps a draft; finishing puts it in Ready to send. */
export default function FormScreen() {
  const { id, entry } = useLocalSearchParams<{ id: string; entry?: string }>();
  // A connected KoboToolbox form is filled in the way KoboCollect does it, from the form's own rows and rules.
  return isKoboId(id) ? <KoboFill key={id} id={id} entry={entry} /> : <ProjectForm id={id} entry={entry} />;
}

function ProjectForm({ id, entry }: { id: string; entry?: string | undefined }) {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const entries = useEntries();
  const [form, setForm] = useState<GetFormOutput | null | undefined>(undefined);
  // One id per filled-in copy: sending it again after a lost reply can never create a second submission.
  const [entryId, setEntryId] = useState(() => entry || Crypto.randomUUID());
  const [finalized, setFinalized] = useState(false);
  // The answers as finalized, for the form's own submitted screen.
  const [kept, setKept] = useState<Responses>({});
  const [sending, setSending] = useState(false);
  const [sendProblem, setSendProblem] = useState<string | null>(null);
  const typed = useRef(false);
  const tools = useRef<StepFormTools | null>(null);
  // The Geospatial Microplanning form is filled in like any other, and sent to the project's microplan.
  // A form with its own theme on the web carries it here: header band, colours, corners and spacing.
  const header = useLookFor(form?.theme).colors;
  // The special forms (Bloomberg, BMZ Eye Health, SARMAAN) are filled in the same way and saved where the web saves them.
  const kind = isMicroplanId(id) ? ("microplan" as const) : isSpecialId(id) ? ("special" as const) : ("form" as const);

  // The chosen ward's facilities and settlements, to pick from as on the web form.
  const assist = useMicroplanAssist(kind === "microplan");

  useEffect(() => {
    let live = true;
    setForm(undefined);
    readBlankForm(id).then((saved) => live && setForm(saved));
    return () => {
      live = false;
    };
  }, [id]);

  const store = useMemo<DraftStore | null>(() => {
    if (!form) return null;
    const meta = { id: entryId, kind, title: form.name, detail: form.projectName, formId: form.id, projectId: form.projectId };
    return {
      load: async () => {
        const body = await readEntryBody(entryId);
        if (body) typed.current = true;
        return body ? { answers: body.answers, step: body.step } : null;
      },
      save: async (draft) => {
        const kept = await saveDraft(meta, draft);
        if (!kept) toast.show({ message: "This phone could not keep the draft. Free some space, then change an answer to save again." });
        return kept;
      },
      // Finalizing turns the draft into the entry in Ready to send; there is nothing separate to clear.
      clear: () => undefined,
    };
  }, [form, entryId, kind, toast]);

  const markTyped = useCallback(() => {
    typed.current = true;
  }, []);

  const finish = async (answers: Responses): Promise<string | null> => {
    if (!form) return "The form is not loaded yet.";
    // A section repeated per item (a report's patients) counts with the form's own.
    const groups = withRepeats(form.groups, form.design, answers).groups;
    const cleaned = answersToSend(groups, answers, "id");
    let payload: Record<string, unknown>;
    if (kind === "microplan") {
      // Checked here by the server's own rules, so an entry finalized without signal is not refused later.
      const problem = microplanProblem(cleaned);
      if (problem) return problem;
      payload = { projectId: form.projectId, entryId, answers: cleaned, completedAt: new Date().toISOString() };
    } else {
      let location: Position | null = Object.values(cleaned).find(isPosition) ?? null;
      if (!location && form.requireLocation) {
        const result = await capturePosition();
        if ("problem" in result) return `This form records where it was filled in. ${result.problem}`;
        location = result.position;
      }
      payload = kind === "special" ? { formId: form.id, entryId, answers: cleaned, location, completedAt: new Date().toISOString() } : { formId: form.id, submissionId: entryId, answers: cleaned, location, completedAt: new Date().toISOString() };
    }
    // Pictures are kept as files with the entry and removed once it is sent or deleted.
    const photos = localPhotosIn(cleaned).map((item) => item.photo);
    const kept = await finalizeForm({ id: entryId, kind, title: form.name, detail: form.projectName, formId: form.id, projectId: form.projectId }, { answers, step: 0, payload, review: reviewOf(groups, answers, "id") }, photos);
    if (!kept) return "This phone could not keep the form. Free some space and try again.";
    success();
    setKept(cleaned);
    setFinalized(true);
    return null;
  };

  // A check for errors applies the microplan's own rules too, so nothing surprises the person at Finalize.
  const extraCheck = useCallback((answers: Responses) => (kind === "microplan" && form ? microplanProblem(answersToSend(withRepeats(form.groups, form.design, answers).groups, answers, "id")) : null), [kind, form]);

  const sendNow = async () => {
    setSending(true);
    setSendProblem(null);
    const result = await sendEntries([entryId]);
    setSending(false);
    if (result.sent) success();
    else if (result.lapsed) {
      setSendProblem("Confirm your account to send. The form is kept in Ready to send.");
      router.push("/reconnect");
    } else if (result.refused) setSendProblem("The server did not accept this form. The reason is shown in Ready to send.");
    else setSendProblem(result.failed ? "The server could not save this form just now. It is kept in Ready to send; try again later." : "There is no connection. The form is kept in Ready to send.");
  };

  const again = () => {
    setEntryId(Crypto.randomUUID());
    typed.current = false;
    setFinalized(false);
    setSendProblem(null);
  };

  const saveAsDraft = () => {
    // Leaving the form saves it; an untouched form leaves nothing behind.
    router.back();
    if (typed.current) toast.show({ message: "Saved in Drafts" });
  };

  // At the end of the form the person chooses, as in KoboCollect: keep it as a draft, or finalize it.
  const keptAsDraft = () => {
    typed.current = true;
    router.back();
    toast.show({ message: "Saved in Drafts. Open it there to finalize it." });
  };

  if (finalized && form) {
    const sent = entries.find((item) => item.id === entryId)?.status === "sent";
    // A form drawn as its web version ends on the web's submitted screen, in its own colours.
    if (form.design) {
      return (
        <View className="flex-1 bg-background">
          <Stack.Screen
            options={{
              title: "",
              headerRight: () => null,
              ...(header ? { headerStyle: { backgroundColor: header.headerBg }, headerTintColor: header.headerText, headerLeft: ({ canGoBack }: { canGoBack?: boolean }) => (canGoBack && Platform.OS !== "web" ? null : <BackButton tint={header.headerText} />) } : {}),
            }}
          />
          <SubmittedScreen name={form.name} design={form.design} theme={form.theme} groups={form.groups} answers={kept} sent={sent} sending={sending} problem={sendProblem} onSend={sendNow} onAgain={again} onDone={() => router.back()} />
        </View>
      );
    }
    return (
      <View className="flex-1 bg-background px-margin" style={{ paddingBottom: insets.bottom + 20 }}>
        <Stack.Screen options={{ title: "", headerRight: () => null }} />
        <View className="flex-1 items-center justify-center gap-inset">
          <SymbolView {...(sent ? symbolProps("checkmark.circle.fill") : symbolProps("tray.full.fill", { android: "inbox" }))} size={72} tintColor={c.primary} />
          <Text accessibilityRole="header" className="text-center text-[28px] font-bold leading-[34px]">
            {sent ? "Sent" : "Ready to send"}
          </Text>
          <Text className="text-center text-[17px]">{form.name}</Text>
          <Text accessibilityLiveRegion="polite" className={sendProblem ? "text-center text-[15px] text-destructive" : "text-center text-[15px] text-muted-foreground"}>
            {sent ? "The server has this form." : (sendProblem ?? "It is kept on this phone. Send it now, or later from Ready to send when you have a connection.")}
          </Text>
        </View>
        <View className="gap-item">
          {sent ? null : (
            <Button disabled={sending} onPress={sendNow}>
              {sending ? "Sending…" : "Send now"}
            </Button>
          )}
          <Button variant={sent ? "default" : "tinted"} disabled={sending} onPress={again}>
            Fill in another
          </Button>
          <Button variant="ghost" disabled={sending} onPress={() => router.back()}>
            Done
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          // A form drawn as its web version names itself in its own header band.
          title: form?.design ? "" : (form?.name ?? "Form"),
          ...(header
            ? {
                headerStyle: { backgroundColor: header.headerBg },
                headerTintColor: header.headerText,
                headerTitleStyle: { color: header.headerText },
                headerLeft: ({ canGoBack }: { canGoBack?: boolean }) => (canGoBack && Platform.OS !== "web" ? null : <BackButton tint={header.headerText} />),
              }
            : {}),
        }}
      />
      {form === undefined ? (
        <ListSkeleton rows={5} />
      ) : form === null || !store ? (
        <EmptyState
          systemImage="square.and.arrow.down"
          title="This form is not on this phone"
          description="Download it while you have a connection, then it opens here any time."
          action={{ label: "Download form", onPress: () => router.replace("/forms/download") }}
        />
      ) : (
        <>
          <HeaderActions tint={header?.headerText} actions={[
              { icon: "list.bullet", label: "Form overview", onPress: () => tools.current?.overview() },
              {
                icon: "ellipsis.circle",
                label: "More",
                menu: [
                  { label: "Check for errors", icon: "checklist", onPress: () => tools.current?.check() },
                  { label: "Save as draft", icon: "square.and.arrow.down", onPress: saveAsDraft },
                ],
              },
            ]}
          />
          <StepForm key={entryId} groups={form.groups} keyBy="id" draftKey={`form:${form.id}`} store={store} submitLabel="Finalize" theme={form.theme} design={form.design} tools={tools} extraCheck={extraCheck} assist={assist} onTouch={markTyped} onSubmit={finish} onSaveDraft={keptAsDraft} />
        </>
      )}
    </View>
  );
}
