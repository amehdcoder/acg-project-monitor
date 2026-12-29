import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";

import { FloatingTabBar } from "@/components/floating-tab-bar";
import { recordsProjects, useHome } from "@/lib/home";
import { useSession } from "@/lib/session";
import { accent, tabs } from "@/lib/tabs";

export default function TabsLayout() {
  const home = useHome();
  // A phone that joined a project by code collects forms only, as the web's account-free workspace does.
  const { device } = useSession();
  const hasRecords = !device && recordsProjects(home.data).length > 0;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: accent }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            // Records is offered only where a project has it set up.
            ...((tab.name === "records" && !hasRecords) || (tab.name === "quizzes" && !!device) ? { href: null } : {}),
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.web }} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
