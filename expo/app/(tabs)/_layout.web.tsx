import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { recordsProjects, useHome } from "@/lib/home";
import { flushOutbox } from "@/lib/outbox";
import { accent, tabs } from "@/lib/tabs";

export default function TabsLayout() {
  const home = useHome();
  const hasRecords = recordsProjects(home.data).length > 0;
  useEffect(() => {
    void flushOutbox();
  }, []);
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
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.web }} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
