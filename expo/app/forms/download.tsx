import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BOTTOM_BAR, BottomBar, CheckRow } from "@/components/check-row";
import { EmptyState } from "@/components/native";
import { ListSkeleton, StatusTag } from "@/components/states";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, listForms, listKoboForms, listMicroplanForms, listSpecialForms } from "@/lib/api.gen";
import { downloadState, type DownloadState } from "@/lib/blank-core";
import { downloadForms, useBlankForms } from "@/lib/blank-forms";
import { fetchWorkspace } from "@/lib/device";
import { useSession } from "@/lib/session";
import { useProject } from "@/lib/project";
import { inProject } from "@/lib/project-core";
import { KOBO_SECTION } from "@/lib/kobo/engine";
import { microplanBlankId } from "@/lib/microplan-core";
import { renewSignIn } from "@/lib/renew";
import { withTimeout } from "@/lib/timeout";

/** One line of the list: a project form, the Geo Microplanning entry form of a project, or one of its special forms. */
interface Form {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  fillable: boolean;
  updatedAt: string;
  /** Why it cannot be fetched, where the server says. */
  reason?: string | null;
}

type Failure = "offline" | "server" | "lapsed" | "off" | "ended";

const FAILURE: Record<Failure, { title: string; description: string; action: string }> = {
  offline: { title: "No connection", description: "Downloading forms needs the internet. Forms already on this phone can still be filled in from Start new form.", action: "Try again" },
  server: { title: "The forms could not be listed", description: "The server did not answer properly. Forms already on this phone can still be filled in from Start new form.", action: "Try again" },
  lapsed: { title: "Confirm your account", description: "The server no longer accepts the sign-in kept on this phone. Confirm your account to download forms; everything saved here stays.", action: "Confirm account" },
  ended: { title: "This phone's project access has ended", description: "Ask your supervisor for the project code and join the project again. Forms and entries already on this phone are kept.", action: "Try again" },
  off: { title: "This account is switched off", description: "Ask your administrator to switch it back on. Forms already on this phone can still be filled in.", action: "Try again" },
};

/** A phone that joined a project by code lists that project's forms, as the project is set up now. */
async function fetchDeviceList(): Promise<Form[]> {
  const workspace = await fetchWorkspace();
  const { id: projectId, name: projectName } = workspace.project;
  return [
    ...workspace.forms.map((form) => ({ id: form.id, name: form.name, projectId, projectName, fillable: form.fillable, updatedAt: form.updatedAt })),
    ...(workspace.microplan ? [{ id: microplanBlankId(projectId), name: workspace.microplan.name, projectId, projectName, fillable: true, updatedAt: workspace.microplan.updatedAt }] : []),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchList(): Promise<Form[]> {
  // A list that cannot be read adds nothing, and the project forms still list; a sign-in problem is still raised.
  const optional = (error: unknown) => {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error;
    return { forms: [] };
  };
  const [forms, microplans, specials, kobo] = await Promise.all([
    withTimeout(listForms()),
    // The project forms still list when the microplanning list cannot be read.
    withTimeout(listMicroplanForms()).catch(optional),
    // The purpose-built forms: Bloomberg, BMZ Eye Health and the SARMAAN forms, where the account is given them.
    withTimeout(listSpecialForms()).catch(optional),
    // The KoboToolbox supervisory checklists connected on the web's Integrated Supervisory Checklist page.
    // An account still waiting for approval simply has none.
    withTimeout(listKoboForms(), 30_000).catch(() => ({ forms: [] })),
  ]);
  return [
    ...forms.forms.map((form) => ({ id: form.id, name: form.name, projectId: form.projectId, projectName: form.projectName, fillable: form.fillable, updatedAt: form.updatedAt })),
    ...microplans.forms.map((form) => ({ id: microplanBlankId(form.projectId), name: form.name, projectId: form.projectId, projectName: form.projectName, fillable: true, updatedAt: form.updatedAt })),
    ...specials.forms.map((form) => ({ id: form.id, name: form.name, projectId: form.projectId, projectName: form.projectName, fillable: true, updatedAt: form.updatedAt })),
    // They belong to no project, so they list under whichever project is open.
    ...kobo.forms.map((form) => ({ id: form.id, name: form.detail ? `${form.name} (${form.detail})` : form.name, projectId: "", projectName: KOBO_SECTION, fillable: form.fillable, updatedAt: form.updatedAt, reason: form.reason })),
  ].sort((a, b) => a.projectName.localeCompare(b.projectName) || a.name.localeCompare(b.name));
}

const STATE: Record<DownloadState, { label: string; tone: string } | null> = {
  new: { label: "New", tone: "active" },
  updated: { label: "Update available", tone: "due" },
  current: null,
};

/** Download form: the forms on the server, with the ones to fetch ticked by the person. Needs a connection. */
export default function DownloadScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const blanks = useBlankForms();
  const joined = !!useSession().device;
  const [listed, setForms] = useState<Form[] | null>(null);
  // As in KoboCollect, the list is the open project's forms; switching project shows another project's.
  const { current } = useProject();
  const forms = useMemo(() => (listed ? listed.filter((form) => inProject(form, current)) : null), [listed, current]);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    setForms(null);
    if (joined) {
      try {
        setForms(await fetchDeviceList());
      } catch (error) {
        const status = error instanceof ApiError ? error.status : null;
        setFailed(status === 403 || status === 401 ? "ended" : status !== null && status >= 400 ? "server" : "offline");
      }
      return;
    }
    try {
      setForms(await fetchList());
    } catch (first) {
      let error = first;
      // A sign-in the server no longer accepts is renewed once, quietly, before the person is asked anything.
      if (first instanceof ApiError && first.status === 401 && (await renewSignIn())) {
        try {
          setForms(await fetchList());
          return;
        } catch (second) {
          error = second;
        }
      }
      // A reply from the server means the phone is online and the list itself failed.
      const status = error instanceof ApiError ? error.status : null;
      setFailed(status === 401 ? "lapsed" : status === 403 ? "off" : status !== null && status >= 400 ? "server" : "offline");
    }
  }, [joined]);

  useEffect(() => {
    void load();
  }, [load]);

  const fetchable = useMemo(() => (forms ?? []).filter((form) => form.fillable), [forms]);
  const allChosen = fetchable.length > 0 && fetchable.every((form) => chosen.has(form.id));

  const toggle = (id: string) =>
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const get = async () => {
    const ids = fetchable.filter((form) => chosen.has(form.id)).map((form) => form.id);
    setProgress(0);
    const result = await downloadForms(ids, setProgress);
    setProgress(null);
    if (result.failed === 0) {
      toast.show({ message: result.downloaded === 1 ? "1 form downloaded" : `${result.downloaded} forms downloaded` });
      router.back();
      return;
    }
    setChosen(new Set());
    toast.show({
      message:
        result.downloaded === 0
          ? "The forms could not be downloaded. Check your connection."
          : `${result.downloaded} downloaded, ${result.failed} could not be. Check your connection and try those again.`,
    });
  };

  if (failed) {
    const shown = FAILURE[failed];
    return (
      <View className="flex-1 bg-background">
        <EmptyState title={shown.title} description={shown.description} action={{ label: shown.action, onPress: failed === "lapsed" ? () => router.push("/reconnect") : load }} />
      </View>
    );
  }
  if (!forms) {
    return (
      <View className="flex-1 bg-background">
        <ListSkeleton />
      </View>
    );
  }

  const count = chosen.size;
  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={forms}
        keyExtractor={(form) => form.id}
        contentContainerStyle={{ paddingBottom: BOTTOM_BAR + insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          forms.length ? (
            <Text className="px-margin pb-stack pt-inset text-[15px] text-muted-foreground">Tick the forms to keep on this phone. Ticking one that is already here fetches its latest version.</Text>
          ) : undefined
        }
        ListEmptyComponent={<EmptyState systemImage="square.and.arrow.down" title="No forms to download yet" description={joined ? "This project has no forms for joined phones yet. They appear here when your supervisor adds them." : current ? `${current.name} has no forms to download yet. Forms appear here when an administrator adds them to this project.` : "Forms appear here when an administrator adds you to a project that has them."} action={{ label: "Check again", onPress: load }} />}
        renderItem={({ item, index }) => {
          const state = STATE[downloadState(item, blanks)];
          return (
            <CheckRow
              title={item.name}
              detail={item.fillable ? `${item.projectName}${state ? "" : " · On this phone"}` : `${item.projectName} · ${item.reason ?? "Not available in the mobile app yet"}`}
              checked={chosen.has(item.id)}
              disabled={!item.fillable || progress !== null}
              onToggle={() => toggle(item.id)}
              divider={index < forms.length - 1}
              trailing={item.fillable && state ? <StatusTag value={state.tone} label={state.label} /> : undefined}
            />
          );
        }}
      />
      {forms.length ? (
        <BottomBar bottomInset={insets.bottom}>
          <View className="flex-row gap-item">
            <Button variant="tinted" className="flex-1" disabled={progress !== null || fetchable.length === 0} onPress={() => setChosen(allChosen ? new Set() : new Set(fetchable.map((form) => form.id)))}>
              {allChosen ? "Clear all" : "Select all"}
            </Button>
            <Button className="flex-[2]" disabled={count === 0 || progress !== null} onPress={get}>
              {progress !== null ? `Downloading ${progress} of ${count}…` : count ? `Get selected (${count})` : "Get selected"}
            </Button>
          </View>
        </BottomBar>
      ) : null}
    </View>
  );
}
