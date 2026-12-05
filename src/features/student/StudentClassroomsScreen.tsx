// Student "My Classrooms": join by code and list joined classrooms.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import JoinClassroomCard from "@/components/classroom/JoinClassroomCard";
import StudentClassroomCard from "@/components/classroom/StudentClassroomCard";
import RefreshButton from "@/components/RefreshButton";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import StudentScreen from "@/components/student/StudentScreen";
import { styles } from "@/features/teacher/generate.styles";
import { classroomService } from "@/services/classroom.service";
import type { StudentClassroom } from "@/types/classroom.types";

export default function StudentClassroomsScreen() {
  const router = useRouter();
  const [classrooms, setClassrooms] = useState<StudentClassroom[] | null>(null);
  const [error, setError] = useState("");

  const fetchClassrooms = useCallback(
    () =>
      classroomService
        .getMyClassrooms()
        .then((list) => {
          setClassrooms(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load classrooms.");
        }),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchClassrooms();
    }, [fetchClassrooms]),
  );

  // Reflect removal by a teacher while this screen is open.
  useFocusPolling(fetchClassrooms);

  let content;
  if (classrooms === null && !error) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading classrooms...</Text>
      </View>
    );
  } else if (error && !classrooms) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>{error}</Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={fetchClassrooms}>
          <Ionicons name="refresh" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (!classrooms || classrooms.length === 0) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="school-outline" size={30} color="#B69AFF" />
        <Text style={styles.sectionHeading}>No classrooms yet</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          Ask your teacher for a classroom code and join above.
        </Text>
      </View>
    );
  } else {
    content = classrooms.map((classroom) => (
      <StudentClassroomCard
        key={classroom.id}
        classroom={classroom}
        onPress={() => router.push(`/(app)/classes/${classroom.id}` as never)}
      />
    ));
  }

  return (
    <StudentScreen>
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>My Classrooms</Text>
        <Text style={styles.subtitle}>
          {classrooms && classrooms.length > 0
            ? `${classrooms.length} joined ${classrooms.length === 1 ? "classroom" : "classrooms"}`
            : "Classrooms you join will appear here."}
        </Text>
      </View>

      <JoinClassroomCard onJoined={fetchClassrooms} />

      <View style={[styles.rowBetween, { justifyContent: "flex-end" }]}>
        <RefreshButton onRefresh={fetchClassrooms} />
      </View>

      <View style={{ gap: 12 }}>{content}</View>
    </StudentScreen>
  );
}
