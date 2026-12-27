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
import { ApiError, listForms, type ListFormsOutput } from "@/lib/api.gen";
import { downloadState, type DownloadState } from "@/lib/blank-core";
import { downloadForms, useBlankForms } from "@/lib/blank-forms";
import { withTimeout } from "@/lib/timeout";

type Form = ListFormsOutput["forms"][number];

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
  const [forms, setForms] = useState<Form[] | null>(null);
  const [failed, setFailed] = useState<"offline" | "server" | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    setForms(null);
    try {
      const result = await withTimeout(listForms());
      setForms(result.forms.sort((a, b) => a.projectName.localeCompare(b.projectName) || a.name.localeCompare(b.name)));
    } catch (error) {
      // A reply from the server means the phone is online and the list itself failed.
      setFailed(error instanceof ApiError && error.status >= 400 ? "server" : "offline");
    }
  }, []);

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
    return (
      <View className="flex-1 bg-background">
        <EmptyState
          title={failed === "offline" ? "No connection" : "The forms could not be listed"}
          description={
            failed === "offline"
              ? "Downloading forms needs the internet. Forms already on this phone can still be filled in from Start new form."
              : "The server did not answer properly. Forms already on this phone can still be filled in from Start new form."
          }
          action={{ label: "Try again", onPress: load }}
        />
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
        ListEmptyComponent={<EmptyState title="No forms yet" description="Forms appear here when an administrator adds you to a project that has them." action={{ label: "Check again", onPress: load }} />}
        renderItem={({ item, index }) => {
          const state = STATE[downloadState(item, blanks)];
          return (
            <CheckRow
              title={item.name}
              detail={item.fillable ? `${item.projectName}${state ? "" : " · On this phone"}` : `${item.projectName} · Not available in the mobile app yet`}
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
