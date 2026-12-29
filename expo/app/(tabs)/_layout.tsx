import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { recordsProjects, useHome } from "@/lib/home";
import { useSession } from "@/lib/session";
import { accent, accentTint, tabs } from "@/lib/tabs";

export default function TabsLayout() {
  const options = usePlatformTabsOptions();
  const home = useHome();
  // A phone that joined a project by code collects forms only, as the web's account-free workspace does.
  const { device } = useSession();
  const hasRecords = !device && recordsProjects(home.data).length > 0;
  return (
    <NativeTabs {...options} tintColor={accent} indicatorColor={accentTint} labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} hidden={(tab.name === "records" && !hasRecords) || (tab.name === "quizzes" && !!device)}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
