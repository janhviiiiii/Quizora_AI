// This prevents the app from redirecting to login while Supabase is still restoring a saved session.
import { Redirect } from "expo-router";

import AppTabs from "@/components/app-tabs";
import { useAuth } from "@/context/auth";
import BrandSplash from "@/components/BrandSplash";

export default function AppLayout() {
  const { user, loading } = useAuth();

  if (loading) return <BrandSplash />;

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (user.role === "teacher") {
    return <Redirect href={"/(teacher)" as never} />;
  }

  return <AppTabs />;
}
