import { Platform, useColorScheme } from "react-native";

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
        <Stack
          screenOptions={{
            headerShown: false,
          }}
        />
        <SplashOverlay />
      </AuthProvider>
    </ThemeProvider>
  );
}
