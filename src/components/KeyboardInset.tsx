// Android: keeps the whole app above the on-screen keyboard, on every device.
//
// Depending on the device and build, Android either shrinks the app's window
// for the keyboard itself or (edge-to-edge) leaves it full height under the
// keyboard. So nothing is assumed: the app's height is remembered while the
// keyboard is closed, and when it opens only the part of the keyboard that
// Android has not already made room for is added as bottom padding.
// (The keyboard *height* is reliable; its reported top edge can be measured
// mid-animation, which is why KeyboardAvoidingView is not used.)
//
// On some devices the safe-area bottom inset also grows by the keyboard height
// while it is open, so the navigation bar height is only read while the
// keyboard is closed and shared through useNavBarInset().
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { Keyboard, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/lib/colors";

const NavBarInsetContext = createContext<number | null>(null);

/** Bottom navigation-bar inset that never includes the keyboard. */
export function useNavBarInset(): number {
  const fromProvider = useContext(NavBarInsetContext);
  const insets = useSafeAreaInsets();
  return fromProvider ?? insets.bottom;
}

export default function KeyboardInset({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Keyboard height as reported by React Native (excludes the navigation bar).
  const [keyboard, setKeyboard] = useState(0);
  // Navigation bar inset, captured only while the keyboard is closed.
  const [navBar, setNavBar] = useState(insets.bottom);
  // How much Android has shrunk the window (for the keyboard).
  const [shrunk, setShrunk] = useState(0);
  // Full app height: the largest seen at the current width (reset on rotation),
  // so it does not matter whether Android resizes before or after the event.
  const full = useRef({ width: 0, height: 0 });

  // Adjusting state while rendering (React's pattern for derived state).
  if (keyboard === 0 && navBar !== insets.bottom) setNavBar(insets.bottom);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    // keyboardDidShow is sent again when the keyboard height changes (e.g. emoji panel).
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKeyboard(Math.max(0, e.endCoordinates.height)),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== full.current.width) full.current = { width, height };
    else full.current.height = Math.max(full.current.height, height);
    setShrunk(full.current.height - height);
  };

  // The keyboard also covers the navigation bar area below it.
  const padding = keyboard > 0 ? Math.max(0, keyboard + navBar - shrunk) : 0;

  return (
    <NavBarInsetContext.Provider value={navBar}>
      <View style={{ flex: 1, backgroundColor: colors.bg }} onLayout={onLayout}>
        <View style={{ flex: 1, paddingBottom: padding }}>{children}</View>
      </View>
    </NavBarInsetContext.Provider>
  );
}
