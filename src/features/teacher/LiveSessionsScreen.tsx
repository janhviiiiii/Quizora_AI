// Teacher "Live Sessions": create a session and list active/past sessions.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import SessionStatusBadge from "@/components/live/SessionStatusBadge";
import ChipSelector from "@/components/quiz/ChipSelector";
import RefreshButton from "@/components/RefreshButton";
import { capitalize } from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { classroomService } from "@/services/classroom.service";
import { quizService } from "@/services/quiz.service";
import {
  defaultDurationSeconds,
  formatDuration,
  sessionService,
  validateDuration,
} from "@/services/session.service";
import type { ClassroomSummary } from "@/types/classroom.types";
import type { QuizSummary } from "@/types/quiz.types";
import type { SessionMode, SessionSummary } from "@/types/session.types";

const MODES: SessionMode[] = ["open", "classroom"];
const MODE_LABELS: Record<SessionMode, string> = {
  open: "Open (anyone with code)",
  classroom: "Classroom only",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LiveSessionsScreen() {
  const router = useRouter();
  // ?quiz=<id>: arrived from "Save & Host Live"; preselect that quiz.
  const { quiz: quizParam } = useLocalSearchParams<{ quiz?: string }>();
  const [hostNotice, setHostNotice] = useState("");

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [quizId, setQuizId] = useState<string | null>(null);
  const [mode, setMode] = useState<SessionMode>("open");
  const [classroomId, setClassroomId] = useState<string | null>(null);
  const [durationMin, setDurationMin] = useState("");
  const [durationSec, setDurationSec] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const creatingRef = useRef(false);

  const selectQuiz = (quiz: QuizSummary) => {
    setQuizId(quiz.id);
    setCreateError("");
    // Default: number of questions x time per question.
    const total = defaultDurationSeconds(quiz.question_count, quiz.time_per_question);
    setDurationMin(String(Math.floor(total / 60)));
    setDurationSec(String(total % 60));
  };

  const durationSeconds =
    (parseInt(durationMin || "0", 10) || 0) * 60 + (parseInt(durationSec || "0", 10) || 0);

  const fetchAll = useCallback(
    () =>
      Promise.all([
        quizService.listQuizzes(),
        classroomService.listClassrooms(),
        sessionService.listSessions(),
      ])
        .then(([q, c, s]) => {
          setQuizzes(q);
          setClassrooms(c);
          setSessions(s);
          setLoadError("");
        })
        .catch((err) => {
          setLoadError(err instanceof Error ? err.message : "Unable to load data.");
        })
        .finally(() => setLoading(false)),
    [],
  );

  const fetchSessions = useCallback(
    () =>
      sessionService
        .listSessions()
        .then(setSessions)
        .catch(() => undefined),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchAll();
    }, [fetchAll]),
  );

  // Preselect the quiz passed in from "Save & Host Live" once quizzes have loaded.
  const preselected = quizParam ? quizzes.find((q) => q.id === quizParam) : undefined;
  if (preselected && quizId !== preselected.id) {
    selectQuiz(preselected);
    setHostNotice(
      `"${preselected.title}" is saved and selected. Choose who can join and the duration, then start the live quiz.`,
    );
  }

  // Clear the param once applied, so later visits don't reselect it.
  useEffect(() => {
    if (quizParam && quizId === quizParam) router.setParams({ quiz: undefined });
  }, [quizParam, quizId, router]);
  useFocusPolling(fetchSessions);

  const selectedQuiz = quizzes.find((q) => q.id === quizId) ?? null;

  const handleCreate = async () => {
    if (creatingRef.current) return;

    if (!selectedQuiz) {
      setCreateError("Please select a quiz.");
      return;
    }
    if (selectedQuiz.question_count === 0) {
      setCreateError("This quiz has no questions.");
      return;
    }
    if (mode === "classroom" && !classroomId) {
      setCreateError("Please select a classroom.");
      return;
    }
    if (parseInt(durationSec || "0", 10) > 59) {
      setCreateError("Seconds must be between 0 and 59.");
      return;
    }
    const durationError = validateDuration(durationSeconds);
    if (durationError) {
      setCreateError(durationError);
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    setCreateError("");
    try {
      const id = await sessionService.createSession(
        selectedQuiz.id,
        mode === "classroom" ? classroomId : null,
        durationSeconds,
      );
      router.push(`/(teacher)/session/${id}` as never);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to create the session.");
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const liveSessions = sessions.filter(
    (s) => s.status === "waiting" || s.status === "active",
  );
  const pastSessions = sessions.filter(
    (s) => s.status === "completed" || s.status === "cancelled",
  );

  const renderSession = (session: SessionSummary) => (
    <Pressable
      key={session.id}
      onPress={() => router.push(`/(teacher)/session/${session.id}` as never)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.quizCard, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.listRow}>
        <Text style={[styles.quizTitle, styles.listRowMain]} numberOfLines={2}>
          {session.quiz_title}
        </Text>
        <SessionStatusBadge status={session.status} />
      </View>
      <View style={styles.metaRow}>
        {session.status === "waiting" || session.status === "active" ? (
          <Text style={[styles.metaText, { color: "#B69AFF", fontWeight: "700", letterSpacing: 2 }]}>
            {session.room_code}
          </Text>
        ) : null}
        <Text style={styles.metaText}>
          {session.mode === "classroom"
            ? `Classroom: ${session.classroom_name ?? "deleted"}`
            : "Open session"}
        </Text>
        <Text style={styles.metaText}>
          {session.participant_count}{" "}
          {session.participant_count === 1 ? "participant" : "participants"}
        </Text>
        <Text style={styles.metaText}>{formatDate(session.created_at)}</Text>
      </View>
    </Pressable>
  );

  if (loading && quizzes.length === 0 && sessions.length === 0) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading live sessions...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.rowBetween}>
        <View style={[styles.headingContainer, { flexShrink: 1 }]}>
          <Text style={styles.heading}>Live Sessions</Text>
          <Text style={styles.subtitle}>
            Host a quiz in real time. Students join with a 6-digit room code.
          </Text>
        </View>
        <RefreshButton onRefresh={fetchAll} />
      </View>

      {loadError ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
          <Text style={[styles.errorText, { flexShrink: 1 }]}>{loadError}</Text>
        </View>
      ) : null}

      {/* Create session */}
      <View style={styles.card}>
        <Text style={styles.sectionHeading}>Start a Live Quiz</Text>

        {hostNotice ? (
          <View
            style={[
              styles.errorBanner,
              { borderColor: "#2F6B45", backgroundColor: "#12261A" },
            ]}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="#4ADE80" />
            <Text style={{ color: "#4ADE80", flexShrink: 1, lineHeight: 20 }}>{hostNotice}</Text>
          </View>
        ) : null}

        <Text style={styles.label}>1. Select a quiz</Text>
        {quizzes.length === 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.subtitle}>You have no saved quizzes yet.</Text>
            <TouchableOpacity
              style={[styles.secondaryButton, { alignSelf: "flex-start" }]}
              onPress={() => router.push("/(teacher)/generate" as never)}
            >
              <Ionicons name="sparkles-outline" size={16} color="#B69AFF" />
              <Text style={styles.secondaryButtonText}>Create a Quiz</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {quizzes.map((quiz) => {
              const selected = quiz.id === quizId;
              return (
                <Pressable
                  key={quiz.id}
                  onPress={() => selectQuiz(quiz)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  style={[
                    styles.optionRow,
                    selected && { backgroundColor: "#2A203B", borderColor: "#B69AFF" },
                  ]}
                >
                  <View style={styles.optionControl}>
                    <Ionicons
                      name={selected ? "radio-button-on" : "ellipse-outline"}
                      size={22}
                      color={selected ? "#B69AFF" : "#AAAAAA"}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.quizTitle, { fontSize: 15, lineHeight: 24 }]}>
                      {quiz.title}
                    </Text>
                    <Text style={styles.metaText}>
                      {quiz.question_count} questions · {capitalize(quiz.difficulty)} ·{" "}
                      {quiz.time_per_question}s per question
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {selectedQuiz ? (
          <>
            <Text style={styles.label}>Assessment duration</Text>
            <Text style={styles.hintText}>
              Default:{" "}
              {formatDuration(
                defaultDurationSeconds(
                  selectedQuiz.question_count,
                  selectedQuiz.time_per_question,
                ),
              )}{" "}
              ({selectedQuiz.question_count} questions × {selectedQuiz.time_per_question}s).
              Students navigate freely within this overall time.
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <TextInput
                style={[styles.input, { width: 90, textAlign: "center" }]}
                keyboardType="number-pad"
                maxLength={3}
                value={durationMin}
                onChangeText={(v) => {
                  setDurationMin(v.replace(/\D/g, ""));
                  setCreateError("");
                }}
                accessibilityLabel="Duration minutes"
              />
              <Text style={styles.metaText}>min</Text>
              <TextInput
                style={[styles.input, { width: 90, textAlign: "center" }]}
                keyboardType="number-pad"
                maxLength={2}
                value={durationSec}
                onChangeText={(v) => {
                  setDurationSec(v.replace(/\D/g, ""));
                  setCreateError("");
                }}
                accessibilityLabel="Duration seconds"
              />
              <Text style={styles.metaText}>sec</Text>
            </View>
            <Text style={styles.hintText}>
              Total: {formatDuration(durationSeconds)} (30 seconds to 4 hours)
            </Text>
          </>
        ) : null}

        <Text style={styles.label}>2. Who can join?</Text>
        <ChipSelector
          options={MODES}
          value={mode}
          onChange={(value) => {
            setMode(value);
            setCreateError("");
          }}
          format={(value) => MODE_LABELS[value]}
        />

        {mode === "classroom" ? (
          classrooms.length === 0 ? (
            <Text style={styles.hintText}>
              You have no classrooms yet. Create one in the Students section.
            </Text>
          ) : (
            <>
              <Text style={styles.label}>Select a classroom</Text>
              <ChipSelector
                options={classrooms.map((c) => c.id)}
                value={classroomId ?? ""}
                onChange={(value) => {
                  setClassroomId(value);
                  setCreateError("");
                }}
                format={(value) => {
                  const room = classrooms.find((c) => c.id === value);
                  return room ? `${room.name} (${room.student_count})` : value;
                }}
              />
            </>
          )
        ) : (
          <Text style={styles.hintText}>
            Any signed-in student with the room code can join.
          </Text>
        )}

        {createError ? <Text style={styles.errorText}>{createError}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, creating && styles.disabledButton]}
          disabled={creating}
          onPress={handleCreate}
          accessibilityRole="button"
        >
          {creating ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name="radio-outline" size={20} color="#0B0B0B" />
          )}
          <Text style={styles.primaryButtonText}>
            {creating ? "Creating..." : "Create Live Session"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Active sessions */}
      <Text style={styles.sectionHeading}>Active Sessions</Text>
      {liveSessions.length === 0 ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="radio-outline" size={28} color="#B69AFF" />
          <Text style={styles.subtitle}>No active sessions.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>{liveSessions.map(renderSession)}</View>
      )}

      {/* Past sessions */}
      <Text style={styles.sectionHeading}>Past Sessions</Text>
      {pastSessions.length === 0 ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="time-outline" size={28} color="#B69AFF" />
          <Text style={styles.subtitle}>Completed sessions will appear here.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>{pastSessions.map(renderSession)}</View>
      )}
    </ScrollView>
  );
}
