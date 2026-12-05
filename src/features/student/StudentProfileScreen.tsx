// Student profile: account details and log out.
import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View } from "react-native";

import StudentScreen from "@/components/student/StudentScreen";
import { useAuth } from "@/context/auth";
import { styles } from "@/features/teacher/generate.styles";

export default function StudentProfileScreen() {
  const { user, logout } = useAuth();

  return (
    <StudentScreen>
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Profile</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Name</Text>
        <Text style={styles.subtitle}>{user?.fullname}</Text>
        <Text style={styles.label}>Email</Text>
        <Text style={styles.subtitle}>{user?.email}</Text>
        <Text style={styles.label}>Role</Text>
        <Text style={styles.subtitle}>Student</Text>
      </View>

      <TouchableOpacity
        style={styles.dangerButton}
        onPress={() => void logout()}
        accessibilityRole="button"
      >
        <Ionicons name="log-out-outline" size={18} color="#F87171" />
        <Text style={styles.dangerButtonText}>Log out</Text>
      </TouchableOpacity>
    </StudentScreen>
  );
}
