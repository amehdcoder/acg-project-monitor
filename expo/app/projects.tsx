import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/native";
import { ProjectBadge } from "@/components/project-switcher";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useBlankForms } from "@/lib/blank-forms";
import { useEntries } from "@/lib/entries";
import { tick } from "@/lib/haptics";
import { useProject } from "@/lib/project";
import { inProject, type Project } from "@/lib/project-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Projects: the open project first, then the others to switch to, as in KoboCollect's project list. */
export default function ProjectsScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { projects, current, choose } = useProject();
  const blanks = useBlankForms();
  const entries = useEntries();

  // What each project has on this phone, so the person can tell where their work is before switching.
  const about = (project: Project): string => {
    const forms = blanks.filter((blank) => inProject(blank, project)).length;
    const ready = entries.filter((entry) => entry.projectId === project.id && entry.status === "ready").length;
    const drafts = entries.filter((entry) => entry.projectId === project.id && entry.status === "draft").length;
    return [
      forms ? count(forms, "form on this phone", "forms on this phone") : "No forms on this phone yet",
      drafts ? count(drafts, "draft", "drafts") : null,
      ready ? `${ready} ready to send` : null,
      project.recordsEnabled ? "Beneficiary Records" : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const ordered = current ? [current, ...projects.filter((project) => project.id !== current.id)] : projects;

  return (
    <FlatList
      className="bg-background"
      data={ordered}
      keyExtractor={(project) => project.id}
      contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 12, flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center" }}
      ListHeaderComponent={
        ordered.length > 1 ? <Text className="pb-stack text-[15px] text-muted-foreground">Forms and Records show one project at a time. Choose the project to work in; work kept on this phone for the others stays where it is.</Text> : undefined
      }
      ListEmptyComponent={<EmptyState systemImage="folder" title="No projects yet" description="Projects appear here when an administrator adds you to one." />}
      renderItem={({ item }) => {
        const open = item.id === current?.id;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: open }}
            accessibilityLabel={open ? `${item.name}, open now` : `Switch to ${item.name}`}
            onPress={() => {
              if (!open) {
                tick();
                choose(item.id);
                toast.show({ message: `Switched to ${item.name}` });
              }
              router.back();
            }}
            className={open ? "min-h-[72px] flex-row items-center gap-item rounded-card border border-primary bg-card px-inset py-item active:bg-muted" : "min-h-[72px] flex-row items-center gap-item rounded-card border border-border bg-card px-inset py-item active:bg-muted"}
          >
            <ProjectBadge name={item.name} active={open} />
            <View className="flex-1 gap-inline">
              <Text className="text-[17px] font-semibold">{item.name}</Text>
              <Text className="text-[13px] text-muted-foreground">{about(item)}</Text>
            </View>
            {open ? <SymbolView {...symbolProps("checkmark.circle.fill")} size={24} tintColor={c.primary} /> : <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />}
          </Pressable>
        );
      }}
    />
  );
}
