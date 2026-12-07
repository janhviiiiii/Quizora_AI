import { Redirect, Stack } from "expo-router";

import { useAuth } from "@/context/auth";
import BrandSplash from "@/components/BrandSplash";

export default function AuthLayout() {
  const { user, loading } = useAuth();

  if (loading) return <BrandSplash />;

  if (user) {
    return (
      <Redirect
        href={user.role === "teacher" ? ("/(teacher)" as never) : ("/(app)" as never)}
      />
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
