// Live quiz screens for students (full screen, outside the tab bar).
import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { useAuth } from "@/context/auth";

export default function LiveLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#0B0B0B",
        }}
      >
        <ActivityIndicator size="large" color="#A78BFA" />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  // Teachers monitor sessions from their own dashboard.
  if (user.role === "teacher") {
    return <Redirect href={"/(teacher)/sessions" as never} />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
