import { Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { ListSkeleton } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { readBlankForm } from "@/lib/blank-forms";
import { formatWhen } from "@/lib/dates";
import { readEntryBody, useEntries } from "@/lib/entries";
import type { EntryKind } from "@/lib/entries-core";
import { withRepeats } from "@/lib/forms/repeats";
import { reviewOf, type Review } from "@/lib/forms/overview";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const KIND: Record<EntryKind, string> = { form: "Form", microplan: "Microplan entry", special: "Form", kobo: "KoboToolbox form", beneficiary: "Registration", service: "Service", document: "Document", cdd: "CDD registration", followup: "Follow-up", referral: "Referral", casesearch: "Case search", assessment: "Livelihood assessment", verification: "Home verification", step: "Pathway step" };

/** One finished entry opened to read, as KoboCollect shows a sent form: every answer, nothing to change. */
export default function ViewEntryScreen() {
  const { entry: id } = useLocalSearchParams<{ entry: string }>();
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const entry = useEntries().find((item) => item.id === id);
  const formId = entry?.formId ?? null;
  const [review, setReview] = useState<Review | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setReview(undefined);
    (async () => {
      const body = await readEntryBody(id);
      if (body?.review?.length) return body.review;
      // A finalized form from before answers were kept to read is shown from its form, when both are still here.
      const form = body && formId && Object.keys(body.answers).length ? await readBlankForm(formId) : null;
      const made = form && body ? reviewOf(withRepeats(form.groups, form.design, body.answers).groups, body.answers, "id") : [];
      return made.length ? made : null;
    })()
      .catch(() => null)
      .then((found) => live && setReview(found));
    return () => {
      live = false;
    };
  }, [id, formId]);

  if (!entry) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState systemImage="doc.text" title="This entry is no longer on this phone" description="Only the most recent sent entries are kept here. The server still has it." />
      </View>
    );
  }

  const sent = entry.status === "sent";
  const when = sent ? `Sent ${formatWhen(entry.sentAt ?? entry.updatedAt)}` : `Finalized ${formatWhen(entry.finalizedAt ?? entry.updatedAt)}`;
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: sent ? "Sent entry" : "Finalized entry" }} />
      <SectionList
        sections={(review ?? []).map((section, index) => ({ ...section, key: `${index}`, data: section.rows }))}
        keyExtractor={(row, index) => `${index}:${row.label}`}
        stickySectionHeadersEnabled={false}
        initialNumToRender={30}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
        ListHeaderComponent={
          <View className="gap-stack px-margin pb-inset pt-inset">
            <Text accessibilityRole="header" className="text-[22px] font-bold leading-[28px]">
              {entry.title}
            </Text>
            <Text className="text-[15px] text-muted-foreground">{[KIND[entry.kind], entry.detail].filter(Boolean).join(" · ")}</Text>
            <View className="mt-stack flex-row items-center gap-item rounded-card bg-muted px-inset py-item">
              <SymbolView {...(sent ? symbolProps("checkmark.circle.fill") : symbolProps("tray.full.fill", { android: "inbox" }))} size={24} tintColor={c.primary} />
              <View className="flex-1 gap-inline">
                <Text className="text-[15px] font-semibold">{when}</Text>
                <Text className="text-[13px] text-muted-foreground">{sent ? "The server has this entry. It can be read here but no longer changed." : "It waits in Ready to send. It can be read here but no longer changed."}</Text>
              </View>
            </View>
            {entry.note ? <Text className="text-[13px] text-destructive">{entry.note}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          review === undefined ? (
            <ListSkeleton rows={5} />
          ) : (
            <Text className="px-margin pt-inset text-center text-[15px] text-muted-foreground">
              The answers of this entry were not kept on this phone, because it was sent before entries could be opened from here. Everything you send from now on can be read here.
            </Text>
          )
        }
        renderSectionHeader={({ section }) => (
          <View className="min-h-[44px] justify-center bg-muted px-margin py-stack">
            <Text accessibilityRole="header" className="text-[15px] font-semibold">
              {section.label}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View className="pl-margin">
            <View className={index < section.rows.length - 1 ? "gap-inline border-b border-border py-item pr-margin" : "gap-inline py-item pr-margin"}>
              <Text className="text-[13px] text-muted-foreground">{item.label}</Text>
              {item.answer !== null ? <Text selectable className="text-[17px]">{item.answer}</Text> : <Text className="text-[17px] text-muted-foreground">Not answered</Text>}
            </View>
          </View>
        )}
      />
    </View>
  );
}
