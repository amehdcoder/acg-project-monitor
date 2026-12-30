import { Host } from "@expo/ui";
import type { ComponentProps } from "react";

import { useFormScheme } from "@/lib/form-scheme";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

type NativeHostProps = ComponentProps<typeof Host>;

/** Expo UI's Host tinted with the app's primary color (SwiftUI tint, Material palette, web stand-ins). */
export function NativeHost({
  seedColor,
  colorScheme,
  ...props
}: NativeHostProps) {
  const colors = useThemeColors();
  const app = useAppColorScheme();
  // Inside a form with its own look, the controls follow that look rather than the phone's setting.
  const scheme = useFormScheme() ?? app;
  return (
    <Host
      seedColor={seedColor ?? colors.primary}
      colorScheme={colorScheme ?? scheme}
      {...props}
    />
  );
}
