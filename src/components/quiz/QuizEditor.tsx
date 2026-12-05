// Shared quiz form: details, question list, add/remove questions and save.
// Used by AI generation review, manual creation and editing an existing quiz.
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import ChipSelector from "@/components/quiz/ChipSelector";
import QuestionEditor from "@/components/quiz/QuestionEditor";
import {
  DIFFICULTIES,
  LIMITS,
  TIME_PER_QUESTION_OPTIONS,
  capitalize,
  createEmptyQuestion,
  validateQuizDraft,
} from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import type { MCQQuestion, QuizDraft } from "@/types/quiz.types";

type Props = {
  initialDraft: QuizDraft;
  submitLabel: string;
  onSubmit: (draft: QuizDraft) => Promise<void>;
  questionsHeading?: string;
  footer?: ReactNode;
  disabled?: boolean;
};

export default function QuizEditor({
  initialDraft,
  submitLabel,
  onSubmit,
  questionsHeading = "Questions",
  footer,
  disabled,
}: Props) {
  const [draft, setDraft] = useState<QuizDraft>(initialDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  const locked = saving || disabled;

  // Keep the preset chips, plus the quiz's current value if it is custom.
  const presets: readonly number[] = TIME_PER_QUESTION_OPTIONS;
  const timeOptions = presets.includes(draft.time_per_question)
    ? presets
    : [...presets, draft.time_per_question].sort((a, b) => a - b);

  const updateDraft = (patch: Partial<QuizDraft>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setError("");
  };

  const updateQuestion = useCallback((index: number, question: MCQQuestion) => {
    setDraft((previous) => ({
      ...previous,
      questions: previous.questions.map((q, i) => (i === index ? question : q)),
    }));
    setError("");
  }, []);

  const removeQuestion = useCallback((index: number) => {
    setDraft((previous) => ({
      ...previous,
      questions: previous.questions.filter((_, i) => i !== index),
    }));
    setError("");
  }, []);

  const addQuestion = () => {
    if (draft.questions.length >= LIMITS.maxQuestions) {
      setError(`A quiz can have at most ${LIMITS.maxQuestions} questions.`);
      return;
    }
    updateDraft({ questions: [...draft.questions, createEmptyQuestion()] });
  };

  const handleSubmit = async () => {
    if (savingRef.current || disabled) return;

    const validationError = validateQuizDraft(draft);
    if (validationError) {
      setError(validationError);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError("");

    try {
      await onSubmit(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the quiz.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.resultsContainer}>
      {/* Quiz details */}
      <View style={styles.card}>
        <Text style={styles.sectionHeading}>Quiz Details</Text>

        <Text style={styles.label}>Quiz Title</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Java OOP Basics"
          placeholderTextColor="#777777"
          maxLength={LIMITS.title}
          editable={!locked}
          value={draft.title}
          onChangeText={(title) => updateDraft({ title })}
        />

        <Text style={styles.label}>Topic</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Java Programming"
          placeholderTextColor="#777777"
          maxLength={LIMITS.topic}
          editable={!locked}
          value={draft.topic}
          onChangeText={(topic) => updateDraft({ topic })}
        />

        <Text style={styles.label}>Difficulty Level</Text>
        <ChipSelector
          options={DIFFICULTIES}
          value={draft.difficulty}
          onChange={(difficulty) => updateDraft({ difficulty })}
          disabled={locked}
          format={capitalize}
        />

        <Text style={styles.label}>Time per Question</Text>
        <ChipSelector
          options={timeOptions}
          value={draft.time_per_question}
          onChange={(time_per_question) => updateDraft({ time_per_question })}
          disabled={locked}
          format={(seconds) => `${seconds}s`}
        />
      </View>

      {/* Questions */}
      <View style={styles.rowBetween}>
        <Text style={styles.sectionHeading}>
          {questionsHeading} ({draft.questions.length})
        </Text>
      </View>

      {draft.questions.length === 0 ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="help-circle-outline" size={28} color="#B69AFF" />
          <Text style={styles.subtitle}>No questions yet. Add one below.</Text>
        </View>
      ) : (
        draft.questions.map((question, index) => (
          <QuestionEditor
            key={index}
            index={index}
            question={question}
            disabled={locked}
            onChange={updateQuestion}
            onRemove={removeQuestion}
          />
        ))
      )}

      <TouchableOpacity
        style={[styles.secondaryButton, locked && styles.disabledButton]}
        disabled={locked}
        onPress={addQuestion}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={20} color="#B69AFF" />
        <Text style={styles.secondaryButtonText}>Add Question Manually</Text>
      </TouchableOpacity>

      {error ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
          <Text style={[styles.errorText, { flexShrink: 1 }]}>{error}</Text>
        </View>
      ) : null}

      <TouchableOpacity
        style={[styles.primaryButton, locked && styles.disabledButton]}
        disabled={locked}
        onPress={handleSubmit}
        accessibilityRole="button"
      >
        {saving ? (
          <ActivityIndicator color="#0B0B0B" />
        ) : (
          <Ionicons name="save-outline" size={20} color="#0B0B0B" />
        )}
        <Text style={styles.primaryButtonText}>
          {saving ? "Saving..." : submitLabel}
        </Text>
      </TouchableOpacity>

      {footer}
    </View>
  );
}
