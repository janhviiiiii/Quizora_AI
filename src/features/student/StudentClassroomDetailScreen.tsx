// Student classroom details with "Leave classroom".
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import RefreshButton from "@/components/RefreshButton";
import StudentScreen from "@/components/student/StudentScreen";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { useAuth } from "@/context/auth";
import { styles } from "@/features/teacher/generate.styles";
import { confirmAction } from "@/lib/confirm";
import { classroomService } from "@/services/classroom.service";
import type { StudentClassroom } from "@/types/classroom.types";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function StudentClassroomDetailScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [classroom, setClassroom] = useState<StudentClassroom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);

  const fetchClassroom = useCallback(
    () =>
      classroomService
        .getMyClassrooms()
        .then((list) => {
          const found = list.find((c) => c.id === id) ?? null;
          setClassroom(found);
          setError(
            found
              ? ""
              : "You are no longer a member of this classroom. Your teacher may have removed you.",
          );
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load the classroom.");
        })
        .finally(() => setLoading(false)),
    [id],
  );

  useEffect(() => {
    void fetchClassroom();
  }, [fetchClassroom]);

  // Reflect removal by the teacher while this screen is open.
  useFocusPolling(fetchClassroom);

  const goBack = () => router.replace("/(app)/classes" as never);

  const handleLeave = async () => {
    if (leaving || !classroom || !user) return;
    const confirmed = await confirmAction(
      "Leave classroom?",
      `You will leave "${classroom.name}". You can rejoin later with the classroom code.`,
      "Leave",
    );
    if (!confirmed) return;

    setLeaving(true);
    setError("");
    try {
      await classroomService.leaveClassroom(classroom.id, user.id);
      goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave the classroom.");
      setLeaving(false);
    }
  };

  return (
    <StudentScreen>
      <View style={styles.rowBetween}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={goBack}
          accessibilityRole="button"
        >
          <Ionicons name="arrow-back" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>My Classrooms</Text>
        </TouchableOpacity>
        <RefreshButton onRefresh={fetchClassroom} />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#B69AFF" />
        </View>
      ) : !classroom ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
          <Text style={[styles.errorText, { textAlign: "center" }]}>{error}</Text>
        </View>
      ) : (
        <>
          <View style={styles.headingContainer}>
            <Text style={styles.heading}>{classroom.name}</Text>
            {classroom.subject ? (
              <Text style={styles.subtitle}>{classroom.subject}</Text>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Teacher</Text>
            <Text style={styles.subtitle}>{classroom.teacher_name}</Text>
            {classroom.batch ? (
              <>
                <Text style={styles.label}>Batch</Text>
                <Text style={styles.subtitle}>{classroom.batch}</Text>
              </>
            ) : null}
            <Text style={styles.label}>Joined</Text>
            <Text style={styles.subtitle}>{formatDate(classroom.joined_at)}</Text>
          </View>

          <View style={[styles.card, styles.centered]}>
            <Ionicons name="radio-outline" size={28} color="#B69AFF" />
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              Live quizzes for this classroom will appear here once your teacher
              starts a session.
            </Text>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.dangerButton, leaving && styles.disabledButton]}
            disabled={leaving}
            onPress={handleLeave}
            accessibilityRole="button"
          >
            {leaving ? (
              <ActivityIndicator color="#F87171" />
            ) : (
              <Ionicons name="exit-outline" size={18} color="#F87171" />
            )}
            <Text style={styles.dangerButtonText}>Leave Classroom</Text>
          </TouchableOpacity>
        </>
      )}
    </StudentScreen>
  );
}
