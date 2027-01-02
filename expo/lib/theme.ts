import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
// The idea: a field register that never loses an entry. Blue is the brand mark's ink; gold marks what still waits to send.
export const palette = {
  light: {
    background: "#ffffff",
    foreground: "#101828",
    card: "#f3f6fa",
    cardForeground: "#101828",
    primary: "#0b6bbf",
    primaryForeground: "#ffffff",
    secondary: "#e8edf5",
    secondaryForeground: "#101828",
    muted: "#edf1f7",
    mutedForeground: "#546078",
    destructive: "#c4261c",
    destructiveForeground: "#ffffff",
    border: "#e2e7f0",
    input: "#edf1f7",
    accent: "#f5dea0",
    accentForeground: "#4a3300",
  },
  dark: {
    background: "#090f1a",
    foreground: "#ecf2fa",
    card: "#131c2c",
    cardForeground: "#ecf2fa",
    primary: "#5cb8f2",
    primaryForeground: "#061628",
    secondary: "#1d293e",
    secondaryForeground: "#ecf2fa",
    muted: "#1a2539",
    mutedForeground: "#a0adc4",
    destructive: "#ff6b60",
    destructiveForeground: "#280604",
    border: "#26334b",
    input: "#1a2539",
    accent: "#544010",
    accentForeground: "#f5dea0",
  },
} as const;

// A call is always drawn on a dark scene, whatever the phone's appearance; green answers, red ends.
export const callColors = { scene: "#08111d", panel: "#14202f", ink: "#ffffff", dim: "#b9c6d8", accept: "#1fa855", end: "#e5372b", active: "#ffffff", activeInk: "#08111d", veil: "rgba(8,17,29,0.45)", chip: "rgba(8,17,29,0.62)", bar: "rgba(20,32,47,0.86)", edge: "rgba(255,255,255,0.25)" } as const;

// One steady colour per person in a group chat; each carries white initials in either appearance.
export const personTones = ["#0b6bbf", "#0f8a6c", "#b4541a", "#8a3fc0", "#c02a5b", "#2d7d9a", "#6a7a12", "#a0522d"] as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};

/** The chat's maps: the pin of a shared place, the pin and ring of a live one, and the ground shown while tiles load. */
export const mapColors = { pin: "#ea4335", live: "#1fa855", liveRing: "rgba(31,168,85,0.28)", land: "#e3e7ec", note: "rgba(255,255,255,0.82)", noteInk: "#3a4252", pinDot: "#ffffff" } as const;
