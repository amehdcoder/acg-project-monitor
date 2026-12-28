import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useProject } from "@/lib/project";
import { projectInitials } from "@/lib/project-core";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** A project's round badge with its initials, as KoboCollect marks each project. */
export function ProjectBadge({ name, active = true, size = 44 }: { name: string; active?: boolean; size?: number }) {
  return (
    <View className={cn("items-center justify-center rounded-full", active ? "bg-primary" : "bg-primary/15")} style={{ width: size, height: size }}>
      <Text className={cn("font-bold", active ? "text-primary-foreground" : "text-primary")} style={{ fontSize: Math.round(size * 0.38) }}>
        {projectInitials(name)}
      </Text>
    </View>
  );
}

/**
 * The open project at the top of Forms and Records. With more than one project it is a button that opens the
 * list of projects to switch between; with one it only names the project.
 */
export function ProjectSwitcher({ detail }: { detail?: string | null | undefined }) {
  const c = useThemeColors();
  const { projects, current } = useProject();
  if (!current) return detail ? <Text className="text-[15px] text-muted-foreground">{detail}</Text> : null;
  const body = (
    <>
      <ProjectBadge name={current.name} />
      <View className="flex-1 gap-inline">
        <Text accessibilityRole="header" className="text-[20px] font-bold leading-[26px]">
          {current.name}
        </Text>
        {detail ? <Text className="text-[15px] text-muted-foreground">{detail}</Text> : null}
      </View>
    </>
  );
  if (projects.length < 2) return <View className="flex-row items-center gap-item py-stack">{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Project: ${current.name}. Switch project.`}
      onPress={() => router.push("/projects")}
      className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card px-inset py-item active:bg-muted"
    >
      {body}
      <View className="items-center gap-inline">
        <SymbolView {...symbolProps("arrow.left.arrow.right", { android: "swap_horiz" })} size={22} tintColor={c.primary} />
        <Text className="text-[12px] font-semibold text-primary">Switch</Text>
      </View>
    </Pressable>
  );
}
