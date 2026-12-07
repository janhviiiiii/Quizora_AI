import { Redirect, Slot } from "expo-router";

import TeacherShell from "@/components/teacher/TeacherShell";
import { useAuth } from "@/context/auth";
import BrandSplash from "@/components/BrandSplash";

export default function TeacherLayout() {
  const { user, loading } = useAuth();

  if (loading) return <BrandSplash />;

  if (!user) return <Redirect href="/login" />;
  if (user.role !== "teacher") return <Redirect href="/(app)" />;

  return (
    <TeacherShell>
      <Slot />
    </TeacherShell>
  );
}
