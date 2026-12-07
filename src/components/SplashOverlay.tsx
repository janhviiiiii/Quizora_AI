// Native only: covers the app with the branded splash until the saved login
// has been restored, then fades out. The OS splash is hidden as soon as this
// overlay is on screen, so there is no gap or flash between the two.
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { Animated, StyleSheet } from "react-native";

import BrandSplash from "@/components/BrandSplash";
import { useAuth } from "@/context/auth";

export function SplashOverlay() {
  const { loading } = useAuth();
  const [visible, setVisible] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (loading) return;
    Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  }, [loading, opacity]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={loading ? "auto" : "none"}
      style={[StyleSheet.absoluteFill, { zIndex: 1000, opacity }]}
      onLayout={() => {
        void SplashScreen.hideAsync();
      }}
    >
      <BrandSplash />
    </Animated.View>
  );
}
