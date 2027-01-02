import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { useChats } from "@/lib/chat";
import { unreadLabel } from "@/lib/chat-core";
import { recordsProjects, useHome } from "@/lib/home";
import { accent, accentTint, tabs } from "@/lib/tabs";

export default function TabsLayout() {
  const options = usePlatformTabsOptions();
  const home = useHome();
  const hasRecords = recordsProjects(home.data).length > 0;
  const chat = useChats();
  return (
    <NativeTabs {...options} tintColor={accent} indicatorColor={accentTint} labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} hidden={(tab.name === "records" && !hasRecords) || (tab.name === "chat" && !chat.enabled)}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
          {tab.name === "chat" && chat.unread > 0 ? <NativeTabs.Trigger.Badge>{unreadLabel(chat.unread)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
