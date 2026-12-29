import { SymbolView, type SFSymbol } from "expo-symbols";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

import type { EmptyStateProps } from "./types";

/**
 * What a list or screen shows while it has nothing in it. Drawn the same on every phone from plain text, so the
 * title and the description always show whole: they take the full width and wrap, and are never shortened.
 */
export function EmptyState({ title, systemImage, description, action }: EmptyStateProps) {
  const c = useThemeColors();
  return (
    <View className="grow items-center justify-center gap-item px-margin py-pause">
      {systemImage ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="mb-stack h-[72px] w-[72px] items-center justify-center rounded-full bg-primary/15">
          <SymbolView {...symbolProps(systemImage as SFSymbol)} size={32} tintColor={c.primary} />
        </View>
      ) : null}
      <Text accessibilityRole="header" className="self-stretch text-center text-[22px] font-bold leading-[28px]">
        {title}
      </Text>
      {description ? <Text className="max-w-[420px] self-center text-center text-[15px] leading-[22px] text-muted-foreground">{description}</Text> : null}
      {action ? (
        <Button className="mt-item min-h-[52px] self-stretch" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}
