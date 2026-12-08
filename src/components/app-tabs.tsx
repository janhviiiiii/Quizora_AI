import { NativeTabs } from "expo-router/native-tabs";
import { useColorScheme } from "react-native";

import { Colors } from "@/constants/theme";

// Student tabs. Names must match the route files in src/app/(app).
const TABS = [
  { name: "index", label: "Home", sf: "house.fill", md: "home" },
  { name: "classes", label: "My Classrooms", sf: "person.3.fill", md: "groups" },
  { name: "attempts", label: "Results", sf: "chart.bar.fill", md: "bar_chart" },
  { name: "profile", label: "Profile", sf: "person.crop.circle.fill", md: "person" },
] as const;

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === "dark" ? "dark" : "light"];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}
    >
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={t.sf} md={t.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
