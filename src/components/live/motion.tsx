// Small, restrained animations built on React Native's Animated API
// (no extra dependencies). Native driver is used where supported.
import { useEffect, useState, type ReactNode } from "react";
import { Animated, Platform, type StyleProp, type ViewStyle } from "react-native";

const NATIVE = Platform.OS !== "web";

// Softly pulsing status dot ("live" indicator).
export function PulseDot({ color = "#4ADE80", size = 8 }: { color?: string; size?: number }) {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.25, duration: 900, useNativeDriver: NATIVE }),
        Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
      }}
    />
  );
}

// Fades and slides content in whenever `triggerKey` changes.
export function FadeIn({
  triggerKey,
  children,
  style,
  delay = 0,
}: {
  triggerKey: string | number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number; // ms; used for gentle staggered entrances
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      delay,
      useNativeDriver: NATIVE,
    }).start();
  }, [triggerKey, progress, delay]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// Thin animated progress bar (value 0..1).
export function ProgressBar({
  value,
  color = "#B69AFF",
  height = 6,
}: {
  value: number;
  color?: string;
  height?: number;
}) {
  const clamped = Math.min(1, Math.max(0, value));
  const [width] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    Animated.timing(width, {
      toValue: clamped,
      duration: 400,
      useNativeDriver: false,
    }).start();
  }, [clamped, width]);

  return (
    <Animated.View
      style={{
        height,
        borderRadius: height,
        backgroundColor: "#2A2A2A",
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={{
          height,
          borderRadius: height,
          backgroundColor: color,
          width: width.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
        }}
      />
    </Animated.View>
  );
}
