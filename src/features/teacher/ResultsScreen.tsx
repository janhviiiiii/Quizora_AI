// Teacher "Results & Analytics": completed live sessions with basic stats.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import RefreshButton from "@/components/RefreshButton";
import { styles } from "@/features/teacher/generate.styles";
import { sessionService } from "@/services/session.service";
import type { SessionSummary } from "@/types/session.types";

function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ResultsScreen() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [error, setError] = useState("");

  const fetchSessions = useCallback(
    () =>
      sessionService
        .listSessions(100)
        .then((list) => {
          setSessions(list.filter((s) => s.status === "completed"));
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load results.");
        }),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchSessions();
    }, [fetchSessions]),
  );

  const completed = sessions ?? [];
  const totalParticipants = completed.reduce((sum, s) => sum + s.participant_count, 0);
  const percentages = completed
    .filter((s) => s.average_score !== null && s.total_questions > 0)
    .map((s) => ((s.average_score as number) / s.total_questions) * 100);
  const overallAverage =
    percentages.length > 0
      ? `${Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length)}%`
      : "–";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.rowBetween}>
        <View style={[styles.headingContainer, { flexShrink: 1 }]}>
          <Text style={styles.heading}>Results & Analytics</Text>
          <Text style={styles.subtitle}>Results from your completed live quizzes.</Text>
        </View>
        <RefreshButton onRefresh={fetchSessions} />
      </View>

      {sessions === null && !error ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#B69AFF" />
        </View>
      ) : error ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
          <Text style={[styles.errorText, { flexShrink: 1 }]}>{error}</Text>
        </View>
      ) : (
        <>
          <View style={styles.buttonRow}>
            <View style={[styles.quizCard, { flexGrow: 1, minWidth: 130 }]}>
              <Text style={styles.metaText}>Completed quizzes</Text>
              <Text style={styles.heading}>{completed.length}</Text>
            </View>
            <View style={[styles.quizCard, { flexGrow: 1, minWidth: 130 }]}>
              <Text style={styles.metaText}>Total participations</Text>
              <Text style={styles.heading}>{totalParticipants}</Text>
            </View>
            <View style={[styles.quizCard, { flexGrow: 1, minWidth: 130 }]}>
              <Text style={styles.metaText}>Average score</Text>
              <Text style={styles.heading}>{overallAverage}</Text>
            </View>
          </View>

          <Text style={styles.sectionHeading}>Completed Sessions</Text>

          {completed.length === 0 ? (
            <View style={[styles.card, styles.centered]}>
              <Ionicons name="bar-chart-outline" size={28} color="#B69AFF" />
              <Text style={[styles.subtitle, { textAlign: "center" }]}>
                No completed live quizzes yet. Results appear here after a session ends.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {completed.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => router.push(`/(teacher)/session/${s.id}` as never)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.quizCard, pressed && { opacity: 0.8 }]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.quizTitle} numberOfLines={2}>
                      {s.quiz_title}
                    </Text>
                    <Ionicons name="chevron-forward" size={18} color="#AAAAAA" />
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>
                      {s.participant_count}{" "}
                      {s.participant_count === 1 ? "participant" : "participants"}
                    </Text>
                    <Text style={styles.metaText}>
                      Avg {s.average_score ?? "–"} / {s.total_questions}
                    </Text>
                    <Text style={styles.metaText}>
                      {s.mode === "classroom"
                        ? s.classroom_name ?? "Classroom"
                        : "Open session"}
                    </Text>
                    <Text style={styles.metaText}>{formatDate(s.ended_at)}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}
