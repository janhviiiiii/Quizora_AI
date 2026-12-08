// Scrollable student page that clears the tab bar
// (bottom native tabs on Android/iOS, floating top tab bar on web).
import type { ReactNode } from "react";
import { Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BottomTabInset } from "@/constants/theme";
import { styles } from "@/features/teacher/generate.styles";

const WEB_TAB_BAR_HEIGHT = 96;

export default function StudentScreen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: Platform.OS === "web" ? WEB_TAB_BAR_HEIGHT : 20,
            paddingBottom: BottomTabInset + 32,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
