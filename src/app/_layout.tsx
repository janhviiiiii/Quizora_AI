import { KeyboardAvoidingView, Platform, useColorScheme } from "react-native";

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";

import * as SplashScreen from "expo-splash-screen";

import { SplashOverlay } from "@/components/SplashOverlay";
import { AuthProvider } from "@/context/auth";
import { useHasMounted } from "@/hooks/use-has-mounted";

if (Platform.OS !== "web") {
  void SplashScreen.preventAutoHideAsync();
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const hasMounted = useHasMounted();

  const shouldUseDarkTheme =
    (Platform.OS !== "web" || hasMounted) && colorScheme === "dark";

  const navigationTheme = shouldUseDarkTheme ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={navigationTheme}>
      <AuthProvider>
        {/* Android draws the app edge-to-edge, so it no longer shrinks the
            window for the keyboard by itself; do it here for every screen so
            the focused field scrolls into view instead of hiding behind it. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "android" ? "padding" : undefined}>
          <Stack
            screenOptions={{
              headerShown: false,
            }}
          />
        </KeyboardAvoidingView>
        <SplashOverlay />
      </AuthProvider>
    </ThemeProvider>
  );
}
