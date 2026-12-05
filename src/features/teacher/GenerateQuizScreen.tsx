// AI quiz generation: generate -> review/edit -> configure -> save.
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import ChipSelector from "@/components/quiz/ChipSelector";
import QuizEditor from "@/components/quiz/QuizEditor";
import {
  AI_QUESTION_COUNTS,
  DEFAULT_AI_QUESTION_COUNT,
  DEFAULT_TIME_PER_QUESTION,
  DIFFICULTIES,
  LIMITS,
  capitalize,
} from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import { confirmAction } from "@/lib/confirm";
import { generateQuiz } from "@/services/ai.service";
import { quizService } from "@/services/quiz.service";
import type { Difficulty, QuizDraft } from "@/types/quiz.types";

type QuestionCount = (typeof AI_QUESTION_COUNTS)[number];

export default function GenerateQuizScreen() {
  const router = useRouter();

  const [topic, setTopic] = useState("");
  const [subtopics, setSubtopics] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [count, setCount] = useState<QuestionCount>(DEFAULT_AI_QUESTION_COUNT);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  // Generated quiz under review; not saved until the teacher confirms.
  const [draft, setDraft] = useState<QuizDraft | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  // Blocks duplicate requests from rapid repeated presses.
  const generatingRef = useRef(false);

  const handleGenerate = async () => {
    if (generatingRef.current) return;

    const trimmedTopic = topic.trim();
    if (!trimmedTopic) {
      setError("Please enter a topic.");
      return;
    }
    if (trimmedTopic.length > LIMITS.topic) {
      setError(`Topic cannot exceed ${LIMITS.topic} characters.`);
      return;
    }
    if (subtopics.trim().length > LIMITS.subtopics) {
      setError(`Subtopics cannot exceed ${LIMITS.subtopics} characters.`);
      return;
    }
    if (!AI_QUESTION_COUNTS.includes(count)) {
      setError("Please select 3, 5 or 10 questions.");
      return;
    }

    generatingRef.current = true;

    try {
      if (draft) {
        const replace = await confirmAction(
          "Replace questions?",
          "Generating again will replace the questions you are reviewing.",
          "Replace",
        );
        if (!replace) return;
      }

      setGenerating(true);
      setError("");

      const response = await generateQuiz({
        topic: trimmedTopic,
        subtopics,
        difficulty,
        count,
      });

      setDraft({
        title: trimmedTopic.slice(0, LIMITS.title),
        topic: trimmedTopic,
        difficulty,
        time_per_question: DEFAULT_TIME_PER_QUESTION,
        questions: response.questions,
      });
      setEditorKey((key) => key + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate questions.",
      );
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  };

  const handleDiscard = async () => {
    const discard = await confirmAction(
      "Discard questions?",
      "The generated questions have not been saved and will be lost.",
      "Discard",
    );
    if (discard) setDraft(null);
  };

  const handleSave = async (finalDraft: QuizDraft) => {
    const id = await quizService.createQuiz(finalDraft);
    router.replace(`/(teacher)/quiz/${id}?saved=1` as never);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.rowBetween}>
        <View style={[styles.headingContainer, { flexShrink: 1 }]}>
          <Text style={styles.heading}>Generate AI Quiz</Text>
          <Text style={styles.subtitle}>
            Generate MCQs with AI, then review and edit them before saving.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.push("/(teacher)/quiz/new" as never)}
          accessibilityRole="button"
        >
          <Ionicons name="create-outline" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Create Manually</Text>
        </TouchableOpacity>
      </View>

      {/* Generation form */}
      <View style={styles.card}>
        <Text style={styles.label}>Topic / Subject</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Java Programming"
          placeholderTextColor="#777777"
          value={topic}
          onChangeText={(value) => {
            setTopic(value);
            setError("");
          }}
          maxLength={LIMITS.topic}
          editable={!generating}
        />

        <Text style={styles.label}>Subtopics (optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. OOP, Inheritance, Polymorphism"
          placeholderTextColor="#777777"
          value={subtopics}
          onChangeText={setSubtopics}
          maxLength={LIMITS.subtopics}
          editable={!generating}
        />
        <Text style={styles.hintText}>Separate multiple subtopics with commas.</Text>

        <Text style={styles.label}>Difficulty Level</Text>
        <ChipSelector
          options={DIFFICULTIES}
          value={difficulty}
          onChange={setDifficulty}
          disabled={generating}
          format={capitalize}
        />

        <Text style={styles.label}>Number of Questions</Text>
        <ChipSelector
          options={AI_QUESTION_COUNTS}
          value={count}
          onChange={setCount}
          disabled={generating}
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, generating && styles.disabledButton]}
          disabled={generating}
          onPress={handleGenerate}
          accessibilityRole="button"
        >
          {generating ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name="sparkles-outline" size={20} color="#0B0B0B" />
          )}
          <Text style={styles.primaryButtonText}>
            {generating
              ? "Generating Questions..."
              : draft
                ? "Generate Again"
                : "Generate MCQs"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Review, configure and save */}
      {draft && (
        <QuizEditor
          key={editorKey}
          initialDraft={draft}
          submitLabel="Save Quiz"
          questionsHeading="Review Questions"
          onSubmit={handleSave}
          disabled={generating}
          footer={
            <TouchableOpacity
              style={[styles.dangerButton, generating && styles.disabledButton]}
              disabled={generating}
              onPress={handleDiscard}
              accessibilityRole="button"
            >
              <Ionicons name="close-circle-outline" size={18} color="#F87171" />
              <Text style={styles.dangerButtonText}>Discard Generated Quiz</Text>
            </TouchableOpacity>
          }
        />
      )}
    </ScrollView>
  );
}
