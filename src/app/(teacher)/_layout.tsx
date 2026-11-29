import { Redirect, Slot } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import TeacherShell from "@/components/teacher/TeacherShell";
import { useAuth } from "@/context/auth";
import { colors } from "@/lib/colors";

export default function TeacherLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;
  if (user.role !== "teacher") return <Redirect href="/(app)" />;

  return (
    <TeacherShell>
      <Slot />
    </TeacherShell>
  );
}
