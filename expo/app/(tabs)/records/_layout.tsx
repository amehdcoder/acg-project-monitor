import { Stack } from "expo-router";
import { Platform } from "react-native";

import { platformStackOptions } from "@/components/native";
import { useThemeColors } from "@/lib/theme";

export default function TabStack() {
  const colors = useThemeColors();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
        contentStyle: { backgroundColor: colors.background },
        ...platformStackOptions,
      }}
    />
  );
}
