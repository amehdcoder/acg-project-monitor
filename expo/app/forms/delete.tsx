import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BOTTOM_BAR, BottomBar, CheckRow } from "@/components/check-row";
import { EmptyState, SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { deleteBlankForms } from "@/lib/blank-forms";
import { useProjectBlanks } from "@/lib/project";
import { formatWhen } from "@/lib/dates";
import { deleteEntries, useEntries } from "@/lib/entries";

type Tab = "saved" | "blank";
interface Row {
  id: string;
  title: string;
  detail: string;
  locked: boolean;
}

const STATUS = { draft: "Draft", ready: "Ready to send", sent: "Sent" } as const;

/** Delete form: removes filled-in entries or blank forms from this phone only. The server keeps what was sent. */
export default function DeleteScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const entries = useEntries();
  const blanks = useProjectBlanks();
  const [tab, setTab] = useState<Tab>("saved");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const rows = useMemo<Row[]>(() => {
    if (tab === "saved") {
      return [...entries]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((entry) => ({ id: entry.id, title: entry.title, detail: [STATUS[entry.status], entry.detail, formatWhen(entry.updatedAt)].filter(Boolean).join(" · "), locked: false }));
    }
    return blanks.map((blank) => {
      // A draft can only be reopened with its blank form, so the form stays while it has drafts.
      const drafts = entries.filter((entry) => entry.status === "draft" && entry.formId === blank.id).length;
      return {
        id: blank.id,
        title: blank.name,
        detail: drafts ? `${blank.projectName} · Has ${drafts === 1 ? "1 draft" : `${drafts} drafts`}; finish or delete ${drafts === 1 ? "it" : "them"} first` : blank.projectName,
        locked: drafts > 0,
      };
    });
  }, [tab, entries, blanks]);

  const picked = rows.filter((row) => chosen.has(row.id) && !row.locked);
  const unsent = tab === "saved" ? entries.filter((entry) => chosen.has(entry.id) && entry.status !== "sent").length : 0;

  const change = (next: Tab) => {
    setTab(next);
    setChosen(new Set());
    setConfirming(false);
  };

  const toggle = (id: string) => {
    setConfirming(false);
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const remove = async () => {
    const ids = picked.map((row) => row.id);
    if (tab === "saved" && !(await deleteEntries(ids))) {
      setConfirming(false);
      toast.show({ message: "This phone could not delete them just now. Try again." });
      return;
    }
    if (tab !== "saved") await deleteBlankForms(ids);
    setChosen(new Set());
    setConfirming(false);
    toast.show({ message: ids.length === 1 ? "1 deleted from this phone" : `${ids.length} deleted from this phone` });
  };

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        contentContainerStyle={{ paddingBottom: BOTTOM_BAR + 40 + insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          <View className="px-margin pb-item pt-inset">
            <SegmentedControl
              options={[
                { label: "Saved forms", value: "saved" },
                { label: "Blank forms", value: "blank" },
              ]}
              value={tab}
              onChange={change}
            />
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            systemImage="trash"
            title={tab === "saved" ? "No saved forms to delete" : "No blank forms to delete"}
            description={tab === "saved" ? "Drafts, entries ready to send and sent entries kept on this phone are listed here." : "Forms you download to this phone are listed here."}
          />
        }
        renderItem={({ item, index }) => (
          <CheckRow title={item.title} detail={item.detail} checked={chosen.has(item.id) && !item.locked} disabled={item.locked} onToggle={() => toggle(item.id)} divider={index < rows.length - 1} />
        )}
      />
      {rows.length ? (
        <BottomBar bottomInset={insets.bottom}>
          {confirming ? (
            <>
              <Text accessibilityLiveRegion="polite" className="text-[15px]">
                {unsent
                  ? `${unsent === 1 ? "1 of these has" : `${unsent} of these have`} not been sent and will be lost. This cannot be undone.`
                  : tab === "saved"
                    ? "Sent entries stay on the server; only this phone's list is cleared."
                    : "The forms can be downloaded again when you have a connection."}
              </Text>
              <View className="flex-row gap-item">
                <Button variant="tinted" className="flex-1" onPress={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button className="flex-1 bg-destructive active:bg-destructive/90" onPress={remove}>
                  {`Delete ${picked.length}`}
                </Button>
              </View>
            </>
          ) : (
            <Button disabled={picked.length === 0} onPress={() => setConfirming(true)}>
              {picked.length ? `Delete selected (${picked.length})` : "Delete selected"}
            </Button>
          )}
        </BottomBar>
      ) : null}
    </View>
  );
}
