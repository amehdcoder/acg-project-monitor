import { useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { formatWhen } from "@/lib/dates";
import { removeFromOutbox, restoreToOutbox, retryRefused, useOutbox } from "@/lib/outbox";
import type { OutboxKind } from "@/lib/outbox-core";

const KIND: Record<OutboxKind, string> = { form: "Form", beneficiary: "Registration", service: "Service" };

export default function OutboxScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const items = useOutbox();
  const [sending, setSending] = useState(false);

  const sendNow = async () => {
    setSending(true);
    const sent = await retryRefused();
    setSending(false);
    toast.show({ message: sent === 0 ? "Nothing could be sent yet" : sent === 1 ? "1 entry sent" : `${sent} entries sent` });
  };

  const remove = (id: string) => {
    const removed = removeFromOutbox(id);
    if (removed) toast.show({ message: "Entry removed", action: { label: "Undo", onPress: () => restoreToOutbox(removed) } });
  };

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 44 + 24 + insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          items.length ? (
            <Text className="px-margin pb-stack pt-inset text-[15px] text-muted-foreground">
              These are saved on this phone and send by themselves when it is online.
            </Text>
          ) : undefined
        }
        ListEmptyComponent={<EmptyState title="Everything is sent" description="Entries you save without a connection wait here until they are sent." />}
        renderItem={({ item, index }) => (
          <View className={index < items.length - 1 ? "mx-margin gap-inline border-b-hairline border-border py-item" : "mx-margin gap-inline py-item"}>
            <Text className="text-[17px]">{item.title}</Text>
            <Text className="text-[13px] text-muted-foreground">
              {KIND[item.kind]} · saved {formatWhen(item.createdAt)}
            </Text>
            {item.refused ? (
              <View className="gap-stack pt-inline">
                <Text className="text-[15px] text-destructive">Not accepted: {item.refused}</Text>
                <View className="flex-row">
                  <Button variant="ghost" onPress={() => remove(item.id)}>
                    Remove
                  </Button>
                </View>
              </View>
            ) : null}
          </View>
        )}
      />
      {items.length ? (
        <View className="absolute bottom-0 left-0 right-0 border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
          <Button disabled={sending} onPress={sendNow}>
            {sending ? "Sending…" : "Send now"}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
