import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BOTTOM_BAR, BottomBar, CheckRow } from "@/components/check-row";
import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { formatWhen } from "@/lib/dates";
import { sendEntries } from "@/lib/entries";
import { useProjectEntries } from "@/lib/project";
import { listOf, type EntryKind } from "@/lib/entries-core";
import { success } from "@/lib/haptics";

const KIND: Record<EntryKind, string> = { form: "Form", microplan: "Microplan entry", special: "Form", kobo: "KoboToolbox form", beneficiary: "Registration", service: "Service", document: "Document", cdd: "CDD registration", followup: "Follow-up", referral: "Referral", casesearch: "Case search", assessment: "Livelihood assessment", verification: "Home verification", step: "Pathway step" };

/** Ready to send: finished entries kept on this phone until the person ticks them and sends them. */
export default function ReadyScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const ready = listOf(useProjectEntries(), "ready");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);

  const picked = ready.filter((entry) => chosen.has(entry.id));
  const allChosen = ready.length > 0 && picked.length === ready.length;

  const toggle = (id: string) =>
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const send = async () => {
    setSending(true);
    const result = await sendEntries(picked.map((entry) => entry.id));
    setSending(false);
    setChosen(new Set());
    if (result.sent) success();
    const sent = result.sent === 1 ? "1 sent" : `${result.sent} sent`;
    const kept = result.refused + result.failed;
    if (result.lapsed) {
      // The entries stay ready; the person confirms their account and sends again.
      toast.show({ message: result.sent ? `${sent}. Confirm your account to send the rest.` : "Confirm your account to send. Your entries are still here." });
      router.push("/reconnect");
    } else if (result.waiting === 0 && kept === 0) toast.show({ message: sent });
    else if (kept) toast.show({ message: `${sent}. ${kept} could not be sent; the reason is shown on each.` });
    else toast.show({ message: result.sent ? `${sent}. ${result.waiting} still here: the connection dropped.` : "Nothing could be sent. Check your connection and try again." });
  };

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={ready}
        keyExtractor={(entry) => entry.id}
        contentContainerStyle={{ paddingBottom: BOTTOM_BAR + insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          ready.length ? <Text className="px-margin pb-stack pt-inset text-[15px] text-muted-foreground">These are kept on this phone. Tick the ones to send when you have a connection.</Text> : undefined
        }
        ListEmptyComponent={<EmptyState systemImage="paperplane" title="Nothing is waiting to be sent" description="Forms you finalize wait here until you send them. Drafts stay in Drafts until they are finalized." />}
        renderItem={({ item, index }) => (
          <CheckRow
            title={item.title}
            detail={[KIND[item.kind], item.detail, `Finalized ${formatWhen(item.finalizedAt ?? item.updatedAt)}`].filter(Boolean).join(" · ")}
            problem={item.refused ? `Not accepted: ${item.refused}` : (item.stuck ?? null)}
            checked={chosen.has(item.id)}
            disabled={sending}
            onToggle={() => toggle(item.id)}
            divider={index < ready.length - 1}
          />
        )}
      />
      {ready.length ? (
        <BottomBar bottomInset={insets.bottom}>
          <View className="flex-row gap-item">
            <Button variant="tinted" className="flex-1" disabled={sending} onPress={() => setChosen(allChosen ? new Set() : new Set(ready.map((entry) => entry.id)))}>
              {allChosen ? "Clear all" : "Select all"}
            </Button>
            <Button className="flex-[2]" disabled={picked.length === 0 || sending} onPress={send}>
              {sending ? "Sending…" : picked.length ? `Send selected (${picked.length})` : "Send selected"}
            </Button>
          </View>
        </BottomBar>
      ) : null}
    </View>
  );
}
