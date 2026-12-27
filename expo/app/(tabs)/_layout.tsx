import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";
import { AppState } from "react-native";

import { usePlatformTabsOptions } from "@/components/native";
import { recordsProjects, useHome } from "@/lib/home";
import { flushOutbox } from "@/lib/outbox";
import { accent, accentTint, tabs } from "@/lib/tabs";

/** Sends whatever is waiting when the app opens and each time it comes back to the front. */
export function useSendWhenActive() {
  useEffect(() => {
    void flushOutbox();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushOutbox();
    });
    return () => subscription.remove();
  }, []);
}

export default function TabsLayout() {
  const options = usePlatformTabsOptions();
  const home = useHome();
  const hasRecords = recordsProjects(home.data).length > 0;
  useSendWhenActive();
  return (
    <NativeTabs {...options} tintColor={accent} indicatorColor={accentTint} labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} hidden={tab.name === "records" && !hasRecords}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
