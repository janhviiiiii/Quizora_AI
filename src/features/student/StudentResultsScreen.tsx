// Student results: completed live quizzes with score and rank.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import MyResultCard from "@/components/live/MyResultCard";
import RefreshButton from "@/components/RefreshButton";
import StudentScreen from "@/components/student/StudentScreen";
import { styles } from "@/features/teacher/generate.styles";
import { sessionService } from "@/services/session.service";
import type { MyLiveResult } from "@/types/session.types";

export default function StudentResultsScreen() {
  const router = useRouter();
  const [results, setResults] = useState<MyLiveResult[] | null>(null);
  const [error, setError] = useState("");

  const fetchResults = useCallback(
    () =>
      sessionService
        .getMyResults()
        .then((list) => {
          setResults(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load your results.");
        }),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchResults();
    }, [fetchResults]),
  );

  return (
    <StudentScreen>
      <View style={styles.rowBetween}>
        <View style={[styles.headingContainer, { flexShrink: 1 }]}>
          <Text style={styles.heading}>Results</Text>
          <Text style={styles.subtitle}>Your quiz scores and history.</Text>
        </View>
        <RefreshButton onRefresh={fetchResults} />
      </View>

      {results === null && !error ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#B69AFF" />
        </View>
      ) : error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : results && results.length > 0 ? (
        <View style={{ gap: 10 }}>
          {results.map((r) => (
            <MyResultCard
              key={r.session_id}
              result={r}
              onPress={() => router.push(`/live/${r.session_id}` as never)}
            />
          ))}
        </View>
      ) : (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="bar-chart-outline" size={30} color="#B69AFF" />
          <Text style={styles.sectionHeading}>No quiz attempts yet</Text>
          <Text style={[styles.subtitle, { textAlign: "center" }]}>
            Results will appear here after you participate in a live quiz.
          </Text>
        </View>
      )}
    </StudentScreen>
  );
}
