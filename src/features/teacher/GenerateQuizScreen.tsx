// AI quiz generation: generate -> review/edit -> configure -> save.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import ChipSelector from "@/components/quiz/ChipSelector";
import AiQuotaBadge from "@/components/teacher/AiQuotaBadge";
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
import { focusText, getPracticeRequest, type PracticeRequest } from "@/lib/practice-focus";
import { AiGenerationError, generateQuiz, getMyAiQuota } from "@/services/ai.service";
import { quizService } from "@/services/quiz.service";
import type { AiQuota, Difficulty, QuizDraft } from "@/types/quiz.types";

type QuestionCount = (typeof AI_QUESTION_COUNTS)[number];

export default function GenerateQuizScreen() {
  const router = useRouter();
  const { practice: practiceToken } = useLocalSearchParams<{ practice?: string }>();

  // Remedial practice mode, opened from Results & Analytics.
  const [practice, setPractice] = useState<PracticeRequest | null>(() =>
    getPracticeRequest(practiceToken),
  );

  const [topic, setTopic] = useState(practice?.topic.slice(0, LIMITS.topic) ?? "");
  const [subtopics, setSubtopics] = useState("");
  const [instructions, setInstructions] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>(practice?.difficulty ?? "medium");
  const [count, setCount] = useState<QuestionCount>(
    practice ? (practice.items.length > 3 ? 5 : 3) : DEFAULT_AI_QUESTION_COUNT,
  );

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  // Generated quiz under review; not saved until the teacher confirms.
  const [draft, setDraft] = useState<QuizDraft | null>(null);
  const [editorKey, setEditorKey] = useState(0);

  // Blocks duplicate requests from rapid repeated presses.
  const generatingRef = useRef(false);

  // Daily AI allowance (enforced on the server; shown here for clarity).
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState("");

  const refreshQuota = useCallback(async () => {
    const latest = await getMyAiQuota();
    setQuota(latest);
    if (latest?.cooldown_seconds) {
      setNow(Date.now());
      setCooldownUntil(Date.now() + latest.cooldown_seconds * 1000);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshQuota();
    }, [refreshQuota]),
  );

  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  // Ticks only while a cooldown is running.
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= cooldownUntil) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const outOfQuota = quota !== null && (quota.remaining <= 0 || quota.paused === true);
  const blocked = generating || cooldownLeft > 0 || outOfQuota;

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
    if (instructions.trim().length > LIMITS.instructions) {
      setError(`Instructions cannot exceed ${LIMITS.instructions} characters.`);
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
      setNotice("");

      const response = await generateQuiz({
        topic: trimmedTopic,
        subtopics,
        difficulty,
        count,
        focus: practice?.items.map(focusText),
        instructions,
        // "Generate again" wants new questions; a first request may reuse today's identical one.
        fresh: draft !== null,
      });

      if (response.reused) {
        setNotice("Reused the questions you generated earlier today for these settings. No AI generation was used.");
      }

      setDraft({
        title: (practice ? `Practice: ${practice.sourceTitle}` : trimmedTopic).slice(0, LIMITS.title),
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
      if (err instanceof AiGenerationError && err.quota) setQuota(err.quota);
    } finally {
      generatingRef.current = false;
      setGenerating(false);
      // Picks up the new remaining count, cooldown and any pause.
      void refreshQuota();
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

  // Save, then open Live Sessions with this quiz preselected and ready to host.
  const handleSaveAndHost = async (finalDraft: QuizDraft) => {
    const id = await quizService.createQuiz(finalDraft);
    router.replace(`/(teacher)/sessions?quiz=${id}` as never);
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

      {/* Remedial practice focus (from Results & Analytics) */}
      {practice ? (
        <View style={[styles.card, { borderColor: "#3A2F55", backgroundColor: "#16121F", gap: 12 }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
              <Ionicons name="school-outline" size={20} color="#B69AFF" />
              <Text style={[styles.sectionHeading, { fontSize: 16, flexShrink: 1 }]}>
                Practice quiz for &quot;{practice.sourceTitle}&quot;
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setPractice(null)}
              disabled={generating}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={{ color: "#B69AFF", fontWeight: "700" }}>Exit practice mode</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.hintText}>
            The AI will write new questions that re-test the concepts students missed below. Remove any
            you don&apos;t want to focus on.
          </Text>
          {practice.items.map((item, i) => (
            <View
              key={`${i}-${item.text}`}
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}
            >
              <Text style={{ color: "#F87171", fontWeight: "800", minWidth: 40 }}>
                {Math.round(item.correctRate)}%
              </Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: "#FFFFFF", lineHeight: 20 }}>{item.text}</Text>
                <Text style={styles.metaText}>Correct answer: {item.correctAnswer}</Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  const items = practice.items.filter((_, j) => j !== i);
                  setPractice(items.length ? { ...practice, items } : null);
                }}
                disabled={generating}
                accessibilityRole="button"
                accessibilityLabel="Remove this question from the practice focus"
                hitSlop={8}
              >
                <Ionicons name="close-circle-outline" size={20} color="#AAAAAA" />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}

      {/* Generation form */}
      <View style={styles.card}>
        {quota ? <AiQuotaBadge quota={quota} /> : null}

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

        <Text style={styles.label}>Instructions for the AI (optional)</Text>
        <TextInput
          style={[styles.input, styles.multilineInput]}
          multiline
          placeholder="e.g. For 2nd-year BCA students, exam-style questions with short code snippets"
          placeholderTextColor="#777777"
          value={instructions}
          onChangeText={(value) => {
            setInstructions(value);
            setError("");
          }}
          maxLength={LIMITS.instructions}
          editable={!generating}
        />
        <Text style={styles.hintText}>
          Describe the students&apos; level, exam style or anything the questions should include.
        </Text>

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
        {notice ? <Text style={[styles.hintText, { color: "#4ADE80" }]}>{notice}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, blocked && styles.disabledButton]}
          disabled={blocked}
          onPress={handleGenerate}
          accessibilityRole="button"
        >
          {generating ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons
              name={cooldownLeft > 0 ? "time-outline" : "sparkles-outline"}
              size={20}
              color="#0B0B0B"
            />
          )}
          <Text style={styles.primaryButtonText}>
            {generating
              ? "Generating Questions..."
              : outOfQuota
                ? quota?.paused
                  ? "AI Temporarily Paused"
                  : "Daily AI Limit Reached"
                : cooldownLeft > 0
                  ? `Wait ${cooldownLeft}s`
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
          secondarySubmit={{
            label: "Save & Host Live",
            icon: "radio-outline",
            onSubmit: handleSaveAndHost,
          }}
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
