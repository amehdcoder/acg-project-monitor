import { SymbolView } from "expo-symbols";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { formatWhen } from "@/lib/dates";
import { useProjectEntries } from "@/lib/project";
import { listOf, SENT_KEPT, type EntryKind } from "@/lib/entries-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const KIND: Record<EntryKind, string> = { form: "Form", microplan: "Microplan entry", beneficiary: "Registration", service: "Service", followup: "Follow-up", referral: "Referral", casesearch: "Case search", assessment: "Livelihood assessment", verification: "Home verification", step: "Pathway step" };

/** Sent: what this phone has handed to the server, newest first. */
export default function SentScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const sent = listOf(useProjectEntries(), "sent");
  return (
    <FlatList
      className="bg-background"
      data={sent}
      keyExtractor={(entry) => entry.id}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      ListEmptyComponent={<EmptyState title="Nothing sent yet" description="Entries you send from Ready to send are listed here." />}
      ListFooterComponent={sent.length >= SENT_KEPT ? <Text className="px-margin pt-inset text-center text-[13px] text-muted-foreground">Showing the last {SENT_KEPT} sent from this phone.</Text> : undefined}
      renderItem={({ item, index }) => (
        <View className="min-h-[60px] flex-row items-center gap-item px-margin">
          <SymbolView {...symbolProps("checkmark.circle.fill")} size={24} tintColor={c.primary} />
          <View className={index < sent.length - 1 ? "flex-1 gap-inline border-b-hairline border-border py-item" : "flex-1 gap-inline py-item"}>
            <Text className="text-[17px]">{item.title}</Text>
            <Text className="text-[13px] text-muted-foreground">{[KIND[item.kind], item.detail, `Sent ${formatWhen(item.sentAt ?? item.updatedAt)}`].filter(Boolean).join(" · ")}</Text>
            {item.note ? <Text className="text-[13px] text-destructive">{item.note}</Text> : null}
          </View>
        </View>
      )}
    />
  );
}
