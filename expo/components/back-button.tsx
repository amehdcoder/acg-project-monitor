import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Platform, Pressable } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** A header back arrow that always has somewhere to go: the previous screen, otherwise the Forms home. */
export function BackButton({ home = false, tint }: { home?: boolean; /** For a header with its own colour. */ tint?: string | undefined }) {
  const router = useRouter();
  const colors = useThemeColors();
  const back = () => {
    if (!home && router.canGoBack()) router.back();
    else router.replace("/");
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={4}
      onPress={back}
      className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
    >
      <SymbolView {...symbolProps(Platform.OS === "ios" ? "chevron.left" : "arrow.left")} size={24} tintColor={tint ?? colors.foreground} />
    </Pressable>
  );
}

/**
 * `headerLeft` for every stack: iOS and Android keep their own back button while there is a screen to return to,
 * and get this one when the screen was opened directly; the web header has no arrow of its own to rely on.
 */
export function backHeaderLeft({ canGoBack }: { canGoBack?: boolean }): ReactNode {
  return canGoBack && Platform.OS !== "web" ? null : <BackButton />;
}

/** `headerLeft` for a tab's first screen other than Forms: back to the Forms home. */
export function homeHeaderLeft(): ReactNode {
  return <BackButton home />;
}
