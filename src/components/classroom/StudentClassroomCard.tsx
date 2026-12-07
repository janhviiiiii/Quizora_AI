// Joined classroom row for the student dashboard and classroom list.
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";
import type { StudentClassroom } from "@/types/classroom.types";

export default function StudentClassroomCard({
  classroom,
  onPress,
}: {
  classroom: StudentClassroom;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open classroom ${classroom.name}`}
      style={({ pressed }) => [styles.quizCard, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.listRow}>
        <Text style={[styles.quizTitle, styles.listRowMain]} numberOfLines={2}>
          {classroom.name}
        </Text>
        <Ionicons name="chevron-forward" size={18} color="#AAAAAA" />
      </View>
      {classroom.subject || classroom.batch ? (
        <Text style={styles.metaText} numberOfLines={1}>
          {[classroom.subject, classroom.batch].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      <Text style={styles.metaText}>Teacher: {classroom.teacher_name}</Text>
    </Pressable>
  );
}
