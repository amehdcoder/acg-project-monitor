import { router, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState, HeaderActions } from "@/components/native";
import { ListSkeleton, LoadProblem, SavedCopyNote } from "@/components/states";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { WaitingStrip } from "@/components/waiting-strip";
import { getForm, listForms, type ListFormsOutput } from "@/lib/api.gen";
import { useHome } from "@/lib/home";
import { flushOutbox, useOutbox } from "@/lib/outbox";
import { useSaved } from "@/lib/saved";
import { signOut } from "@/lib/session";
import { listKeys, writeJson } from "@/lib/storage";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Form = ListFormsOutput["forms"][number];

/** Saves every form's questions on the phone, so a form opens without signal. One at a time, quietly. */
async function keepFormsForOffline(forms: Form[]) {
  for (const form of forms) {
    if (!form.fillable) continue;
    try {
      await writeJson(`saved:form:${form.id}`, await getForm({ id: form.id }));
    } catch {
      return;
    }
  }
}

export default function FormsScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const toast = useToast();
  const home = useHome();
  const waiting = useOutbox();
  const forms = useSaved("forms", async () => (await listForms()).forms);
  const [drafts, setDrafts] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      listKeys("draft:form:").then(setDrafts);
    }, []),
  );

  useEffect(() => {
    if (forms.data && !forms.offline) void keepFormsForOffline(forms.data);
  }, [forms.data, forms.offline]);

  const sections = useMemo(() => {
    const byProject = new Map<string, { title: string; data: Form[] }>();
    for (const form of forms.data ?? []) {
      const section = byProject.get(form.projectId) ?? { title: form.projectName, data: [] };
      section.data.push(form);
      byProject.set(form.projectId, section);
    }
    return [...byProject.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [forms.data]);

  const refresh = async () => {
    await Promise.all([forms.refresh(), home.refresh(), flushOutbox()]);
  };

  const leave = async () => {
    if (waiting.length) {
      // Signing out clears this phone's saved work, so entries still waiting must be sent first.
      toast.show({ message: "Send the waiting entries before signing out", action: { label: "Open", onPress: () => router.push("/outbox") } });
      return;
    }
    await signOut();
  };

  return (
    <>
      <Stack.Screen options={{ title: "Forms" }} />
      <HeaderActions
        actions={[
          {
            icon: "person.circle",
            label: "Account",
            menu: [
              { label: "Waiting to send", icon: "icloud.and.arrow.up", onPress: () => router.push("/outbox") },
              { label: "Sign out", icon: "rectangle.portrait.and.arrow.right", destructive: true, onPress: leave },
            ],
          },
        ]}
      />
      {forms.loading ? (
        <ListSkeleton />
      ) : forms.failed ? (
        <LoadProblem what="Your forms" onRetry={forms.refresh} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(form) => form.id}
          contentInsetAdjustmentBehavior="automatic"
          stickySectionHeadersEnabled
          refreshControl={<RefreshControl refreshing={forms.refreshing} onRefresh={refresh} />}
          contentContainerStyle={{
            paddingTop: Platform.OS === "ios" ? 8 : 12,
            paddingBottom: clearance + insets.bottom + 32,
            width: "100%",
            maxWidth: 640,
            alignSelf: "center",
            flexGrow: 1,
          }}
          ListHeaderComponent={
            <View>
              {home.data ? <Text className="px-margin pb-inset text-[15px] text-muted-foreground">{home.data.user.name}</Text> : null}
              {forms.offline ? <SavedCopyNote /> : null}
              <WaitingStrip />
            </View>
          }
          ListEmptyComponent={
            <EmptyState title="No forms yet" description="Forms appear here when an administrator adds you to a project that has them." action={{ label: "Check again", onPress: refresh }} />
          }
          renderSectionHeader={({ section }) => (
            <View className="bg-background px-margin pb-stack pt-item">
              <Text accessibilityRole="header" className="text-[13px] font-semibold uppercase text-primary" style={{ letterSpacing: 0.6 }}>
                {section.title}
              </Text>
            </View>
          )}
          renderItem={({ item, index, section }) => {
            const draft = drafts.includes(item.id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.name}${draft ? ", draft saved" : ""}${item.fillable ? "" : ", not available in the mobile app yet"}`}
                disabled={!item.fillable}
                onPress={() => router.push({ pathname: "/form/[id]", params: { id: item.id } })}
                className="min-h-[56px] flex-row items-center gap-item px-margin active:bg-muted"
              >
                <SymbolView {...symbolProps(draft ? "square.and.pencil" : "doc.text")} size={24} tintColor={item.fillable ? c.primary : c.mutedForeground} />
                <View className={index < section.data.length - 1 ? "flex-1 flex-row items-center gap-item border-b-hairline border-border py-item" : "flex-1 flex-row items-center gap-item py-item"}>
                  <View className="flex-1 gap-inline">
                    <Text className={item.fillable ? "text-[17px]" : "text-[17px] text-muted-foreground"}>{item.name}</Text>
                    {draft ? <Text className="text-[13px] font-semibold text-primary">Draft saved. Tap to continue.</Text> : null}
                    {item.fillable ? null : <Text className="text-[13px] text-muted-foreground">Not available in the mobile app yet</Text>}
                  </View>
                  {item.fillable ? <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} /> : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </>
  );
}
