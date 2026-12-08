// Full-screen branded loading screen. Matches the native splash (same mark,
// same background) so the hand-off from the OS splash is seamless.
import { Image } from "expo-image";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export const SPLASH_BG = "#0B0B0B";

export default function BrandSplash({ message }: { message?: string }) {
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel="Loading Quizora AI">
      <Image source={require("@/assets/images/splash-icon.png")} style={styles.mark} contentFit="contain" />
      <Text style={styles.title}>Quizora AI</Text>
      <Text style={styles.tagline}>AI-powered live quizzes</Text>
      <ActivityIndicator size="small" color="#B69AFF" style={styles.spinner} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SPLASH_BG,
    padding: 24,
  },
  // Same size as the native splash image (app.json imageWidth). The image has
  // transparent padding around the mark, so the title is pulled up into it.
  mark: { width: 180, height: 180 },
  title: { marginTop: -28, color: "#FFFFFF", fontSize: 26, fontWeight: "900", letterSpacing: 0.3 },
  tagline: { marginTop: 4, color: "#9A93A8", fontSize: 14, fontWeight: "600" },
  spinner: { marginTop: 28 },
  message: { marginTop: 10, color: "#777777", fontSize: 12 },
});
