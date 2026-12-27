import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

interface Props {
  title: string;
  /** A second line: the project, when it was saved, or why it cannot be chosen. */
  detail?: string;
  /** A third line that needs attention, such as why the server refused an entry. */
  problem?: string | null;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
  trailing?: ReactNode;
  divider?: boolean;
}

/** A list row with a tick box, as in Download form, Ready to send and Delete form. */
export function CheckRow({ title, detail, problem, checked, disabled, onToggle, trailing, divider }: Props) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      aria-checked={checked}
      accessibilityLabel={[title, detail, problem].filter(Boolean).join(", ")}
      disabled={disabled}
      onPress={onToggle}
      className="min-h-[60px] flex-row items-center gap-item px-margin active:bg-muted"
    >
      <SymbolView {...(checked ? symbolProps("checkmark.square.fill", { android: "check_box" }) : symbolProps("square", { android: "check_box_outline_blank" }))} size={26} tintColor={disabled ? c.border : checked ? c.primary : c.mutedForeground} />
      <View className={divider ? "flex-1 flex-row items-center gap-item border-b-hairline border-border py-item" : "flex-1 flex-row items-center gap-item py-item"}>
        <View className="flex-1 gap-inline">
          <Text className={disabled ? "text-[17px] text-muted-foreground" : "text-[17px]"}>{title}</Text>
          {detail ? <Text className="text-[13px] text-muted-foreground">{detail}</Text> : null}
          {problem ? <Text className="text-[13px] text-destructive">{problem}</Text> : null}
        </View>
        {trailing}
      </View>
    </Pressable>
  );
}

/** The bar pinned to the bottom of a list screen, holding its one action in thumb reach. */
export function BottomBar({ children, bottomInset }: { children: ReactNode; bottomInset: number }) {
  return (
    <View className="absolute bottom-0 left-0 right-0 gap-stack border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: bottomInset + 12 }}>
      {children}
    </View>
  );
}

/** Height a list leaves free under its last row for the bar above. */
export const BOTTOM_BAR = 44 + 12 + 12;
