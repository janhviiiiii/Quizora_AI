// Student dashboard: welcome, live quiz code (next phase), classrooms, attempts.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import JoinClassroomCard from "@/components/classroom/JoinClassroomCard";
import StudentClassroomCard from "@/components/classroom/StudentClassroomCard";
import RefreshButton from "@/components/RefreshButton";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import StudentScreen from "@/components/student/StudentScreen";
import { useAuth } from "@/context/auth";
import { styles } from "@/features/teacher/generate.styles";
import { classroomService } from "@/services/classroom.service";
import type { StudentClassroom } from "@/types/classroom.types";

const ROOM_CODE_PATTERN = /^\d{6}$/;

export default function StudentHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const firstName = user?.fullname?.trim().split(/\s+/)[0] || "Student";

  const [classrooms, setClassrooms] = useState<StudentClassroom[] | null>(null);
  const [error, setError] = useState("");

  const [roomCode, setRoomCode] = useState("");
  const [roomMessage, setRoomMessage] = useState("");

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

  // Live sessions are built in the next phase; do not simulate a join.
  const handleJoinLiveQuiz = () => {
    if (!ROOM_CODE_PATTERN.test(roomCode)) {
      setRoomMessage("Room codes have 6 digits.");
      return;
    }
    setRoomMessage(
      "Live quizzes are not available yet. This feature will be enabled in the next update.",
    );
  };

  return (
    <StudentScreen>
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Welcome, {firstName}!</Text>
        <Text style={styles.subtitle}>
          Join classrooms, participate in quizzes and track your progress.
        </Text>
      </View>

      {/* Join live quiz (pending next phase) */}
      <View style={styles.card}>
        <Text style={styles.sectionHeading}>Join a Live Quiz</Text>
        <Text style={styles.subtitle}>Enter the room code shared by your teacher.</Text>
        <TextInput
          style={[styles.input, { letterSpacing: 4, fontWeight: "700" }]}
          placeholder="6-digit room code"
          placeholderTextColor="#777777"
          keyboardType="number-pad"
          maxLength={6}
          value={roomCode}
          onChangeText={(value) => {
            setRoomCode(value.replace(/\D/g, ""));
            setRoomMessage("");
          }}
        />
        {roomMessage ? <Text style={styles.hintText}>{roomMessage}</Text> : null}
        <TouchableOpacity
          style={[styles.secondaryButton, { alignSelf: "flex-start" }]}
          onPress={handleJoinLiveQuiz}
          accessibilityRole="button"
        >
          <Ionicons name="play-outline" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Join Quiz</Text>
        </TouchableOpacity>
      </View>

      <JoinClassroomCard onJoined={fetchClassrooms} />

      {/* My classrooms */}
      <View style={styles.rowBetween}>
        <Text style={styles.sectionHeading}>My Classrooms</Text>
        <View style={styles.buttonRow}>
          {classrooms && classrooms.length > 3 ? (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => router.push("/(app)/classes" as never)}
            >
              <Text style={styles.secondaryButtonText}>View all</Text>
            </TouchableOpacity>
          ) : null}
          <RefreshButton onRefresh={fetchClassrooms} />
        </View>
      </View>

      {classrooms === null && !error ? (
        <View style={styles.centered}>
          <ActivityIndicator color="#B69AFF" />
        </View>
      ) : error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : classrooms && classrooms.length > 0 ? (
        <View style={{ gap: 10 }}>
          {classrooms.slice(0, 3).map((classroom) => (
            <StudentClassroomCard
              key={classroom.id}
              classroom={classroom}
              onPress={() => router.push(`/(app)/classes/${classroom.id}` as never)}
            />
          ))}
        </View>
      ) : (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="school-outline" size={28} color="#B69AFF" />
          <Text style={[styles.subtitle, { textAlign: "center" }]}>
            You have not joined any classrooms yet.
          </Text>
        </View>
      )}

      {/* Attempts: available after live quizzes are implemented */}
      <Text style={styles.sectionHeading}>Recent Attempts</Text>
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="document-text-outline" size={28} color="#B69AFF" />
        <Text style={styles.quizTitle}>No quiz attempts yet</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          Participate in a quiz to see your results here.
        </Text>
      </View>
    </StudentScreen>
  );
}
