// Scrollable student page that clears the tab bar: the bottom bar in the
// Android/iOS app and on phone-width web, the floating top bar on wider web
// screens (see components/app-tabs*.tsx).
import type { ReactNode } from "react";
import { Platform, ScrollView, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  StudentBottomTabBarHeight,
  WebCompactTabsMaxWidth,
  WebTopTabBarHeight,
} from "@/constants/theme";
import { styles } from "@/features/teacher/generate.styles";

export default function StudentScreen({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const topBar = Platform.OS === "web" && width >= WebCompactTabsMaxWidth;
  const paddingTop = topBar ? WebTopTabBarHeight : 20;
  const paddingBottom = topBar ? 32 : StudentBottomTabBarHeight + insets.bottom + 24;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.container, { paddingTop, paddingBottom }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
