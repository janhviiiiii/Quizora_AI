import { Pressable, Text, View } from "react-native";

import { useAuth } from "@/context/auth";
import { usePalette } from "@/lib/colors";

export default function TeacherSettings() {
  const c = usePalette();
  const { user, logout } = useAuth();

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: c.bg, padding: 20 }}>
      <Text style={{ color: c.text, fontSize: 22, fontWeight: "800" }}>Settings</Text>
      <Text style={{ color: c.text, fontWeight: "600" }}>{user?.fullname}</Text>
      <Text style={{ color: c.muted }}>{user?.email}</Text>
      <Pressable
        onPress={logout}
        style={{ marginTop: 12, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, backgroundColor: c.primary }}
      >
        <Text style={{ color: "#17121F", fontWeight: "800" }}>Log out</Text>
      </Pressable>
    </View>
  );
}
