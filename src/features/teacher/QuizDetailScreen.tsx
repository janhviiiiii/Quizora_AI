// View, edit and delete a saved quiz.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import QuizEditor from "@/components/quiz/QuizEditor";
import { styles } from "@/features/teacher/generate.styles";
import { confirmAction } from "@/lib/confirm";
import { quizService } from "@/services/quiz.service";
import type { QuizDraft, QuizWithQuestions } from "@/types/quiz.types";

function toDraft(quiz: QuizWithQuestions): QuizDraft {
  return {
    title: quiz.title,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    time_per_question: quiz.time_per_question,
    questions: quiz.questions.map((q) => ({
      question_text: q.question_text,
      options: [...q.options],
      correct_answer: q.correct_answer,
      explanation: q.explanation,
    })),
  };
}

export default function QuizDetailScreen() {
  const router = useRouter();
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();

  const [quiz, setQuiz] = useState<QuizWithQuestions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(saved ? "Quiz saved successfully." : "");
  const [deleting, setDeleting] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const deletingRef = useRef(false);

  // State updates happen only in async callbacks.
  const fetchQuiz = useCallback(
    () =>
      quizService
        .getQuiz(id ?? "")
        .then((data) => {
          setQuiz(data);
          setEditorKey((key) => key + 1);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load the quiz.");
        })
        .finally(() => setLoading(false)),
    [id],
  );

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    return fetchQuiz();
  }, [fetchQuiz]);

  useEffect(() => {
    void fetchQuiz();
  }, [fetchQuiz]);

  const handleUpdate = async (draft: QuizDraft) => {
    if (!id) return;
    setMessage("");
    await quizService.updateQuiz(id, draft);
    setMessage("Changes saved successfully.");
    await load();
  };

  const handleDelete = async () => {
    if (!id || deletingRef.current) return;

    const confirmed = await confirmAction(
      "Delete quiz?",
      `"${quiz?.title ?? "This quiz"}" and all of its questions will be permanently deleted.`,
      "Delete",
    );
    if (!confirmed) return;

    deletingRef.current = true;
    setDeleting(true);
    setMessage("");
    setError("");

    try {
      await quizService.deleteQuiz(id);
      router.replace("/(teacher)/quizzes" as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete the quiz.");
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const backButton = (
    <TouchableOpacity
      style={[styles.secondaryButton, { alignSelf: "flex-start" }]}
      onPress={() => router.replace("/(teacher)/quizzes" as never)}
      accessibilityRole="button"
    >
      <Ionicons name="arrow-back" size={18} color="#B69AFF" />
      <Text style={styles.secondaryButtonText}>My Quizzes</Text>
    </TouchableOpacity>
  );

  let body;

  if (loading && !quiz) {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading quiz...</Text>
      </View>
    );
  } else if (!quiz) {
    body = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>
          {error || "Quiz not found."}
        </Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={load}>
          <Ionicons name="refresh" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.headingContainer}>
          <Text style={styles.heading}>{quiz.title}</Text>
          <Text style={styles.subtitle}>
            Review or edit this quiz. Changes are saved only when you press Save
            Changes.
          </Text>
        </View>

        {message ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle-outline" size={20} color="#4ADE80" />
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>{error}</Text>
          </View>
        ) : null}

        <QuizEditor
          key={editorKey}
          initialDraft={toDraft(quiz)}
          submitLabel="Save Changes"
          onSubmit={handleUpdate}
          disabled={deleting || loading}
          footer={
            <TouchableOpacity
              style={[styles.dangerButton, deleting && styles.disabledButton]}
              disabled={deleting}
              onPress={handleDelete}
              accessibilityRole="button"
            >
              {deleting ? (
                <ActivityIndicator color="#F87171" />
              ) : (
                <Ionicons name="trash-outline" size={18} color="#F87171" />
              )}
              <Text style={styles.dangerButtonText}>
                {deleting ? "Deleting..." : "Delete Quiz"}
              </Text>
            </TouchableOpacity>
          }
        />
      </>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {backButton}
      {body}
    </ScrollView>
  );
}
