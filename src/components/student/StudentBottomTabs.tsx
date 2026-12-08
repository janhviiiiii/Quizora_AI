// Student bottom navigation: used in the Android/iOS app and on phone-width
// web (see components/app-tabs*.tsx). Same dark/purple look everywhere.
import { Ionicons } from "@expo/vector-icons";
import { TabList, TabListProps, Tabs, TabSlot, TabTrigger, TabTriggerSlotProps } from "expo-router/ui";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StudentBottomTabBarHeight } from "@/constants/theme";
import { usePalette } from "@/lib/colors";

type IconName = keyof typeof Ionicons.glyphMap;

// Hrefs must match the route files in src/app/(app).
export const STUDENT_TABS: {
  name: string;
  href: string;
  label: string;
  short: string;
  icon: IconName;
  activeIcon: IconName;
}[] = [
  { name: "index", href: "/(app)", label: "Home", short: "Home", icon: "home-outline", activeIcon: "home" },
  {
    name: "classes",
    href: "/(app)/classes",
    label: "My Classrooms",
    short: "Classes",
    icon: "people-outline",
    activeIcon: "people",
  },
  {
    name: "attempts",
    href: "/(app)/attempts",
    label: "Results",
    short: "Results",
    icon: "bar-chart-outline",
    activeIcon: "bar-chart",
  },
  {
    name: "profile",
    href: "/(app)/profile",
    label: "Profile",
    short: "Profile",
    icon: "person-circle-outline",
    activeIcon: "person-circle",
  },
];

export default function StudentBottomTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <BottomTabList>
          {STUDENT_TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href as never} asChild>
              <BottomTabButton icon={t.icon} activeIcon={t.activeIcon} label={t.short} />
            </TabTrigger>
          ))}
        </BottomTabList>
      </TabList>
    </Tabs>
  );
}

function BottomTabButton({
  isFocused,
  icon,
  activeIcon,
  label,
  ...props
}: TabTriggerSlotProps & { icon: IconName; activeIcon: IconName; label: string }) {
  const c = usePalette();
  const color = isFocused ? c.primary : c.muted;
  return (
    <Pressable
      {...(props as object)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.icon, isFocused && styles.iconActive]}>
        <Ionicons name={isFocused ? activeIcon : icon} size={20} color={color} />
      </View>
      <Text numberOfLines={1} style={[styles.label, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

// Android/iOS: hidden while the keyboard is open, so it does not sit on top
// of the keyboard while typing (e.g. the room code).
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

function BottomTabList(props: TabListProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  return (
    <View
      {...props}
      style={[
        styles.bar,
        {
          backgroundColor: c.card,
          borderTopColor: c.border,
          height: StudentBottomTabBarHeight + insets.bottom,
          paddingBottom: insets.bottom,
        },
        keyboardOpen && { display: "none" },
      ]}
    >
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    borderTopWidth: 1,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  icon: {
    width: 52,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconActive: {
    backgroundColor: "rgba(182,154,255,0.16)",
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
  },
});
