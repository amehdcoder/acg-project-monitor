import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { useChats } from "@/lib/chat";
import { unreadLabel } from "@/lib/chat-core";
import { recordsProjects, useHome } from "@/lib/home";
import { accent, tabs } from "@/lib/tabs";

export default function TabsLayout() {
  const home = useHome();
  const hasRecords = recordsProjects(home.data).length > 0;
  const chat = useChats();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: accent }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            // Records is offered only where a project has it set up.
            ...(tab.name === "records" && !hasRecords ? { href: null } : {}),
            // Chat belongs to accounts: a phone that joined with a project code has none.
            ...(tab.name === "chat" && !chat.enabled ? { href: null } : {}),
            ...(tab.name === "chat" && chat.unread > 0 ? { tabBarBadge: unreadLabel(chat.unread) } : {}),
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.web }} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
