// Student dashboard: welcome, join live quiz, classrooms, recent attempts.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import JoinClassroomCard from "@/components/classroom/JoinClassroomCard";
import StudentClassroomCard from "@/components/classroom/StudentClassroomCard";
import MyResultCard from "@/components/live/MyResultCard";
import RefreshButton from "@/components/RefreshButton";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import StudentScreen from "@/components/student/StudentScreen";
import { useAuth } from "@/context/auth";
import { styles } from "@/features/teacher/generate.styles";
import { classroomService } from "@/services/classroom.service";
import {
  normalizeRoomCode,
  sessionService,
  validateRoomCode,
} from "@/services/session.service";
import type { StudentClassroom } from "@/types/classroom.types";
import type { ActiveParticipation, MyLiveResult } from "@/types/session.types";

export default function StudentHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const firstName = user?.fullname?.trim().split(/\s+/)[0] || "Student";

  const [classrooms, setClassrooms] = useState<StudentClassroom[] | null>(null);
  const [error, setError] = useState("");

  const [roomCode, setRoomCode] = useState("");
  const [roomMessage, setRoomMessage] = useState("");
  const [joining, setJoining] = useState(false);
  const joiningRef = useRef(false);

  const [activeSessions, setActiveSessions] = useState<ActiveParticipation[]>([]);
  const [recentResults, setRecentResults] = useState<MyLiveResult[] | null>(null);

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

  // Live quizzes the student already joined (resume) and recent results.
  const fetchLive = useCallback(
    () =>
      Promise.all([
        sessionService
          .listMyActiveSessions()
          .then(setActiveSessions)
          .catch(() => setActiveSessions([])),
        sessionService
          .getMyResults()
          .then((list) => setRecentResults(list.slice(0, 3)))
          .catch(() => setRecentResults([])),
      ]),
    [],
  );

  const fetchAll = useCallback(
    () => Promise.all([fetchClassrooms(), fetchLive()]),
    [fetchClassrooms, fetchLive],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchAll();
    }, [fetchAll]),
  );

  // Reflect removal by a teacher / new sessions while this screen is open.
  useFocusPolling(fetchAll);

  const handleJoinLiveQuiz = async () => {
    const validation = validateRoomCode(roomCode);
    if (validation) {
      setRoomMessage(validation);
      return;
    }
    if (joiningRef.current) return;
    joiningRef.current = true;
    setJoining(true);
    setRoomMessage("");
    try {
      const sessionId = await sessionService.joinSession(normalizeRoomCode(roomCode));
      setRoomCode("");
      router.push(`/live/${sessionId}` as never);
    } catch (err) {
      setRoomMessage(err instanceof Error ? err.message : "Unable to join the quiz.");
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  return (
    <StudentScreen>
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Welcome, {firstName}!</Text>
        <Text style={styles.subtitle}>
          Join classrooms, participate in quizzes and track your progress.
        </Text>
      </View>

      {/* Resume a live quiz already joined */}
      {activeSessions.map((s) => (
        <TouchableOpacity
          key={s.id}
          style={[styles.card, { borderColor: "#B69AFF" }]}
          onPress={() => router.push(`/live/${s.id}` as never)}
          accessibilityRole="button"
        >
          <View style={styles.rowBetween}>
            <View style={{ flexShrink: 1, gap: 4 }}>
              <Text style={styles.quizTitle}>{s.quiz_title}</Text>
              <Text style={styles.subtitle}>
                {s.status === "active"
                  ? "Quiz in progress. Tap to continue."
                  : "Joined. Waiting for the teacher to start."}
              </Text>
            </View>
            <Ionicons name="play-circle" size={30} color="#B69AFF" />
          </View>
        </TouchableOpacity>
      ))}

      {/* Join live quiz */}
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
          style={[
            styles.secondaryButton,
            { alignSelf: "flex-start" },
            joining && styles.disabledButton,
          ]}
          onPress={handleJoinLiveQuiz}
          disabled={joining}
          accessibilityRole="button"
        >
          {joining ? (
            <ActivityIndicator size="small" color="#B69AFF" />
          ) : (
            <Ionicons name="play-outline" size={18} color="#B69AFF" />
          )}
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

      {/* Recent completed live quizzes */}
      <View style={styles.rowBetween}>
        <Text style={styles.sectionHeading}>Recent Attempts</Text>
        {recentResults && recentResults.length > 0 ? (
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.push("/(app)/attempts" as never)}
          >
            <Text style={styles.secondaryButtonText}>View all</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {recentResults === null ? (
        <View style={styles.centered}>
          <ActivityIndicator color="#B69AFF" />
        </View>
      ) : recentResults.length > 0 ? (
        <View style={{ gap: 10 }}>
          {recentResults.map((r) => (
            <MyResultCard
              key={r.session_id}
              result={r}
              onPress={() => router.push(`/live/${r.session_id}` as never)}
            />
          ))}
        </View>
      ) : (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="document-text-outline" size={28} color="#B69AFF" />
          <Text style={styles.quizTitle}>No quiz attempts yet</Text>
          <Text style={[styles.subtitle, { textAlign: "center" }]}>
            Participate in a quiz to see your results here.
          </Text>
        </View>
      )}
    </StudentScreen>
  );
}
