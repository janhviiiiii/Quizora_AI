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
import { confirmAction } from "@/lib/confirm";
import type { MCQQuestion, QuizDraft } from "@/types/quiz.types";

type Props = {
  initialDraft: QuizDraft;
  submitLabel: string;
  onSubmit: (draft: QuizDraft) => Promise<void>;
  // Optional second save action, e.g. "Save & Host Live".
  secondarySubmit?: {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onSubmit: (draft: QuizDraft) => Promise<void>;
  };
  questionsHeading?: string;
  footer?: ReactNode;
  disabled?: boolean;
};

export default function QuizEditor({
  initialDraft,
  submitLabel,
  onSubmit,
  secondarySubmit,
  questionsHeading = "Questions",
  footer,
  disabled,
}: Props) {
  const [draft, setDraft] = useState<QuizDraft>(initialDraft);
  const [saving, setSaving] = useState<"primary" | "secondary" | null>(null);
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  const locked = saving !== null || disabled;
  const flaggedCount = draft.questions.filter((q) => q.review_flags?.length).length;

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

  const handleSubmit = async (which: "primary" | "secondary") => {
    if (savingRef.current || disabled) return;
    const submit = which === "secondary" ? secondarySubmit?.onSubmit : onSubmit;
    if (!submit) return;

    const validationError = validateQuizDraft(draft);
    if (validationError) {
      setError(validationError);
      return;
    }

    savingRef.current = true;
    try {
      // AI questions flagged by the automatic checks need a human look first.
      if (flaggedCount > 0) {
        const proceed = await confirmAction(
          "Unchecked AI warnings",
          `${flaggedCount} question${flaggedCount === 1 ? " is" : "s are"} still flagged for review. Save anyway?`,
          "Save anyway",
        );
        if (!proceed) return;
      }

      setSaving(which);
      setError("");
      await submit(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the quiz.");
    } finally {
      savingRef.current = false;
      setSaving(null);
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

      {flaggedCount > 0 ? (
        <View style={[styles.errorBanner, { backgroundColor: "#2A2210", borderColor: "#5C4A1A" }]}>
          <Ionicons name="warning-outline" size={20} color="#FBBF24" />
          <Text style={{ color: "#FBBF24", flexShrink: 1, lineHeight: 20 }}>
            Automatic checks flagged {flaggedCount} question{flaggedCount === 1 ? "" : "s"} where the
            AI may be wrong. Review the highlighted questions and mark them as checked.
          </Text>
        </View>
      ) : null}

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

      {secondarySubmit ? (
        <TouchableOpacity
          style={[styles.primaryButton, locked && styles.disabledButton]}
          disabled={locked}
          onPress={() => void handleSubmit("secondary")}
          accessibilityRole="button"
        >
          {saving === "secondary" ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name={secondarySubmit.icon} size={20} color="#0B0B0B" />
          )}
          <Text style={styles.primaryButtonText}>
            {saving === "secondary" ? "Saving..." : secondarySubmit.label}
          </Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={[
          secondarySubmit ? styles.secondaryButton : styles.primaryButton,
          locked && styles.disabledButton,
        ]}
        disabled={locked}
        onPress={() => void handleSubmit("primary")}
        accessibilityRole="button"
      >
        {saving === "primary" ? (
          <ActivityIndicator color={secondarySubmit ? "#B69AFF" : "#0B0B0B"} />
        ) : (
          <Ionicons name="save-outline" size={20} color={secondarySubmit ? "#B69AFF" : "#0B0B0B"} />
        )}
        <Text style={secondarySubmit ? styles.secondaryButtonText : styles.primaryButtonText}>
          {saving === "primary" ? "Saving..." : submitLabel}
        </Text>
      </TouchableOpacity>

      {footer}
    </View>
  );
}
