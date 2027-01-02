// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import Constants from "expo-constants";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useLayoutEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LovableApiGate } from "../components/lovable-api-gate";
import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import { isEmbeddedWeb, LovablePreviewSafeArea } from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { backHeaderLeft } from "@/components/back-button";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { IncomingCallHost } from "@/components/incoming-call";
import { ChatProvider } from "@/lib/chat";
import { PlacesProvider } from "@/lib/places";
import { ProjectProvider } from "@/lib/project";
import { HomeProvider } from "../lib/home";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { useFreshness } from "../lib/freshness";
import { useSession } from "../lib/session";
import { navigationThemes, useAppColorScheme, useThemeColors } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: { classList: { toggle(token: string, force?: boolean): void } };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload gets the home screen under it, so back works.
// Resolved from existing routes: an anchor naming a missing route throws on launch.
const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context("./", true, /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/)
    : null;

/** Returns the route name of the app's home screen, or undefined when there is no single one. */
function findHomeRoute(routeFiles: string[]): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map((file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]);
  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;
  // A group without its own _layout names its home route "(group)/index".
  const group = groups[0];
  // Expo Router splits an array group such as "(home,search)" into routes named per member.
  if (group?.includes(",")) return undefined;
  return routeFiles.some((file) => file.startsWith(`./${group}/_layout.`)) ? group : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes ? findHomeRoute(homeRoutes.keys()) : undefined;
  },
};

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const colors = useThemeColors();
  const { signedIn, loading, device } = useSession();
  // While signed in and open, the lists on screen are kept in step with the server without anyone asking.
  useFreshness(signedIn);

  useLayoutEffect(() => {
    // Native applies app.json's userInterfaceStyle itself; on web nothing reads it, so seed NativeWind's store.
    if (Platform.OS !== "web") return;
    colorScheme.set(userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle);
  }, []);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  // A few milliseconds on Android and web, while storage answers which screens have had their entrance.
  if (!entranceReady || loading) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigationThemes[scheme]}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <StatusBar style="auto" />
                <ExpandHost>
                  <LovableApiGate>
                    <HomeProvider enabled={signedIn} device={!!device}>
                      <PlacesProvider enabled={signedIn}>
                      <ProjectProvider>
                      <ChatProvider enabled={signedIn && !device}>
                      <Stack
                        screenOptions={{
                          headerShown: true,
                          headerShadowVisible: false,
                          headerBackButtonDisplayMode: "minimal",
                          headerLeft: backHeaderLeft,
                          headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
                          contentStyle: { backgroundColor: colors.background },
                          ...platformStackOptions,
                        }}
                      >
                        {/* Everything but sign-in belongs to an account: forms and records are never shown without one. */}
                        <Stack.Protected guard={signedIn}>
                          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                          <Stack.Screen name="form/[id]" options={{ title: "Form" }} />
                          <Stack.Screen name="record/[id]" options={{ title: "Record" }} />
                          <Stack.Screen name="record/new" options={{ title: "Register a person" }} />
                          <Stack.Screen name="record/service" options={{ title: "Record a service" }} />
                          <Stack.Screen name="record/people" options={{ title: "All records" }} />
                          <Stack.Screen name="record/work" options={{ title: "Follow-ups" }} />
                          <Stack.Screen name="record/follow-up" options={{ title: "Document a follow-up" }} />
                          <Stack.Screen name="record/case-search" options={{ title: "Case search" }} />
                          <Stack.Screen name="record/case-new" options={{ title: "Document a case" }} />
                          <Stack.Screen name="record/cdd-new" options={{ title: "Register a CDD" }} />
                          <Stack.Screen name="record/referral" options={{ title: "Make a referral" }} />
                          <Stack.Screen name="record/find" options={{ title: "Find a record" }} />
                          <Stack.Screen name="record/pathway" options={{ title: "Livelihood pathway" }} />
                          <Stack.Screen name="record/livelihood-work" options={{ title: "Livelihood follow-up" }} />
                          <Stack.Screen name="record/livelihood-assessment" options={{ title: "Vulnerability assessment" }} />
                          <Stack.Screen name="record/livelihood-verification" options={{ title: "Home verification" }} />
                          <Stack.Screen name="quiz/[id]" options={{ title: "Quiz" }} />
                          <Stack.Screen name="chat/[id]" options={{ title: "Chat" }} />
                          <Stack.Screen name="call" options={{ headerShown: false, presentation: "fullScreenModal", gestureEnabled: false, animation: "fade" }} />
                          <Stack.Screen name="forms/start" options={{ title: "Start new form" }} />
                          <Stack.Screen name="forms/drafts" options={{ title: "Drafts" }} />
                          <Stack.Screen name="forms/ready" options={{ title: "Ready to send" }} />
                          <Stack.Screen name="forms/sent" options={{ title: "Sent" }} />
                          <Stack.Screen name="forms/view" options={{ title: "Sent entry" }} />
                          <Stack.Screen name="forms/download" options={{ title: "Download form" }} />
                          <Stack.Screen name="forms/delete" options={{ title: "Delete form" }} />
                          <Stack.Screen name="projects" options={{ title: "Projects", presentation: "modal" }} />
                          <Stack.Screen name="reconnect" options={{ title: "Confirm your account" }} />
                        </Stack.Protected>
                        <Stack.Protected guard={!signedIn}>
                          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
                          <Stack.Screen name="use-project-code" options={{ title: "Join a project" }} />
                        </Stack.Protected>
                      </Stack>
                      <IncomingCallHost />
                      </ChatProvider>
                      </ProjectProvider>
                      </PlacesProvider>
                    </HomeProvider>
                  </LovableApiGate>
                </ExpandHost>
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
