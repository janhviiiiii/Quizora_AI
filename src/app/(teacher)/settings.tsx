// Teacher settings: profile details, display-name editing, password change.
import { ScrollView } from "react-native";

import AccountSettings from "@/components/account/AccountSettings";
import { usePalette } from "@/lib/colors";

export default function TeacherSettings() {
  const c = usePalette();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <AccountSettings role="teacher" title="Settings" subtitle="Manage your profile and account security." />
    </ScrollView>
  );
}
