// Teacher "My Quizzes": saved quizzes from Supabase.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { capitalize } from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import { quizService } from "@/services/quiz.service";
import type { QuizSummary } from "@/types/quiz.types";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function QuizzesScreen() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setQuizzes(await quizService.listQuizzes());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load quizzes.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload whenever the screen gains focus (after create/edit/delete).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const createButtons = (
    <View style={styles.buttonRow}>
      <TouchableOpacity
        style={[styles.primaryButton, { marginTop: 0, paddingHorizontal: 18 }]}
        onPress={() => router.push("/(teacher)/generate" as never)}
        accessibilityRole="button"
      >
        <Ionicons name="sparkles-outline" size={18} color="#0B0B0B" />
        <Text style={styles.primaryButtonText}>Generate with AI</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.secondaryButton}
        onPress={() => router.push("/(teacher)/quiz/new" as never)}
        accessibilityRole="button"
      >
        <Ionicons name="create-outline" size={18} color="#B69AFF" />
        <Text style={styles.secondaryButtonText}>Create Manually</Text>
      </TouchableOpacity>
    </View>
  );

  let content;

  if (loading && quizzes.length === 0) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading quizzes...</Text>
      </View>
    );
  } else if (error) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>{error}</Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={load}>
          <Ionicons name="refresh" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (quizzes.length === 0) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="book-outline" size={30} color="#B69AFF" />
        <Text style={styles.sectionHeading}>No quizzes yet</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          Generate a quiz with AI or create one manually to get started.
        </Text>
      </View>
    );
  } else {
    content = quizzes.map((quiz) => (
      <Pressable
        key={quiz.id}
        onPress={() => router.push(`/(teacher)/quiz/${quiz.id}` as never)}
        accessibilityRole="button"
        accessibilityLabel={`Open quiz ${quiz.title}`}
        style={({ pressed }) => [styles.quizCard, pressed && { opacity: 0.8 }]}
      >
        <View style={styles.listRow}>
          <Text style={[styles.quizTitle, styles.listRowMain]} numberOfLines={2}>
            {quiz.title}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{capitalize(quiz.difficulty)}</Text>
          </View>
        </View>

        <Text style={styles.metaText} numberOfLines={1}>
          {quiz.topic}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {quiz.question_count}{" "}
            {quiz.question_count === 1 ? "question" : "questions"}
          </Text>
          <Text style={styles.metaText}>{quiz.time_per_question}s per question</Text>
          <Text style={styles.metaText}>Created {formatDate(quiz.created_at)}</Text>
        </View>
      </Pressable>
    ));
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
    >
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>My Quizzes</Text>
        <Text style={styles.subtitle}>
          {quizzes.length > 0
            ? `${quizzes.length} saved ${quizzes.length === 1 ? "quiz" : "quizzes"}`
            : "Create, review and manage your quizzes."}
        </Text>
      </View>

      {createButtons}

      <View style={{ gap: 12 }}>{content}</View>
    </ScrollView>
  );
}
