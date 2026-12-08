// Student live assessment: lobby -> self-paced timed quiz -> results.
//
// - Questions arrive in this student's own server-randomized order.
// - Each selection is saved to the server immediately (serialized queue so
//   the latest choice always wins); answers survive refresh/reconnect.
// - The overall deadline is the server's; after it (or after submitting)
//   the server rejects changes and finalizes from the saved answers.
// - Correctness is never revealed until the session has ended.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import LiveLeaderboard from "@/components/live/LiveLeaderboard";
import LiveOptionRow from "@/components/live/LiveOptionRow";
import { FadeIn, ProgressBar, PulseDot } from "@/components/live/motion";
import QuestionNavigator from "@/components/live/QuestionNavigator";
import SessionResultsView from "@/components/live/SessionResultsView";
import SessionStatusBadge from "@/components/live/SessionStatusBadge";
import TimerBadge from "@/components/live/TimerBadge";
import { styles } from "@/features/teacher/generate.styles";
import { useLiveSession } from "@/hooks/use-live-session";
import { confirmAction } from "@/lib/confirm";
import { applyParticipantUpdate } from "@/lib/live-leaderboard";
import { formatDuration, sessionService } from "@/services/session.service";
import type {
  AssessmentQuestion,
  LiveLeaderboardEntry,
  LiveParticipantUpdate,
  SessionResults,
} from "@/types/session.types";

export default function StudentLiveScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 960;

  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardEntry[]>([]);
  const fetchLeaderboard = useCallback(
    () =>
      id
        ? sessionService
            .getLeaderboard(id)
            .then(setLeaderboard)
            .catch(() => undefined)
        : Promise.resolve(),
    [id],
  );

  // Leaderboard rows pushed over the WebSocket are merged locally.
  const onParticipant = useCallback(
    (update: LiveParticipantUpdate) => setLeaderboard((prev) => applyParticipantUpdate(prev, update)),
    [],
  );

  const { state, loading, error, connected, refresh, remainingSeconds, timeUp } =
    useLiveSession(id, { asTeacher: false, onRefresh: fetchLeaderboard, onParticipant });

  const [questions, setQuestions] = useState<AssessmentQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [assessmentError, setAssessmentError] = useState("");
  const [current, setCurrent] = useState(0);
  const [showBoard, setShowBoard] = useState(false);

  const [pendingSaves, setPendingSaves] = useState(0);
  const [saveError, setSaveError] = useState("");
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submittingRef = useRef(false);

  const [results, setResults] = useState<SessionResults | null>(null);
  const [resultsError, setResultsError] = useState("");

  const status = state?.status;

  // Load this student's question sequence and saved answers once active.
  useEffect(() => {
    if (status !== "active" || !id) return;
    let active = true;
    sessionService
      .getAssessment(id)
      .then((data) => {
        if (!active) return;
        setQuestions(data.questions);
        setAnswers(data.answers);
        setAssessmentError("");
      })
      .catch((err) => {
        if (active) {
          setAssessmentError(
            err instanceof Error ? err.message : "Unable to load the questions.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [status, id]);

  // Load results once the session is completed.
  useEffect(() => {
    if (status !== "completed" || !id) return;
    let active = true;
    sessionService
      .getResults(id)
      .then((data) => {
        if (active) {
          setResults(data);
          setResultsError("");
        }
      })
      .catch((err) => {
        if (active) {
          setResultsError(err instanceof Error ? err.message : "Unable to load results.");
        }
      });
    return () => {
      active = false;
    };
  }, [status, id]);

  const submitted = !!state?.my_submitted;
  const locked = status !== "active" || submitted || timeUp || submitting;

  // Saves are queued so they reach the server in the order they were made.
  const enqueueSave = (position: number, option: number | null, previous?: number) => {
    if (!id) return;
    setPendingSaves((n) => n + 1);
    saveQueueRef.current = saveQueueRef.current
      .then(() => sessionService.saveAnswer(id, position, option))
      .then(() => setSaveError(""))
      .catch((err) => {
        setSaveError(err instanceof Error ? err.message : "Unable to save your answer.");
        setAnswers((prev) => {
          const next = { ...prev };
          if (previous === undefined) delete next[position];
          else next[position] = previous;
          return next;
        });
        void refresh();
      })
      .finally(() => setPendingSaves((n) => n - 1));
  };

  const handleSelect = (position: number, option: number) => {
    if (locked) return;
    const previous = answers[position];
    if (previous === option) return;
    setAnswers((prev) => ({ ...prev, [position]: option }));
    enqueueSave(position, option, previous);
  };

  const handleClear = (position: number) => {
    if (locked) return;
    const previous = answers[position];
    if (previous === undefined) return;
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[position];
      return next;
    });
    enqueueSave(position, null, previous);
  };

  const total = questions?.length ?? state?.total_questions ?? 0;
  const answeredCount = questions
    ? questions.filter((q) => answers[q.position] !== undefined).length
    : 0;
  const unansweredCount = total - answeredCount;

  const handleSubmit = async () => {
    if (!id || submittingRef.current || locked) return;
    const confirmed = await confirmAction(
      "Submit quiz?",
      `Answered ${answeredCount} of ${total}.` +
        (unansweredCount > 0
          ? ` ${unansweredCount} unanswered ${unansweredCount === 1 ? "question" : "questions"} will receive 0 marks.`
          : "") +
        " You cannot change your answers after submitting.",
      "Submit Quiz",
    );
    if (!confirmed) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      await saveQueueRef.current; // make sure every selection reached the server
      await sessionService.submitAssessment(id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to submit the quiz.");
    } finally {
      await refresh();
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const goHome = () => router.replace("/(app)" as never);

  const board = (live: boolean) => (
    <LiveLeaderboard
      entries={leaderboard}
      totalQuestions={state?.total_questions ?? 0}
      live={live}
    />
  );

  let body;

  if (loading && !state) {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Connecting to the quiz...</Text>
      </View>
    );
  } else if (!state) {
    body = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>
          {error || "This live quiz is not available."}
        </Text>
      </View>
    );
  } else if (state.status === "waiting") {
    // ---------- Waiting lobby ----------
    body = (
      <FadeIn triggerKey="waiting" style={{ gap: 20 }}>
        <View
          style={[
            styles.card,
            styles.centered,
            {
              paddingVertical: 32,
              borderColor: "#3B2E5A",
              shadowColor: "#B69AFF",
              shadowOpacity: 0.25,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 0 },
              elevation: 6,
            },
          ]}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: "#2A203B",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="hourglass-outline" size={30} color="#B69AFF" />
          </View>
          <Text style={[styles.heading, { textAlign: "center" }]}>{state.quiz_title}</Text>
          <Text style={[styles.subtitle, { textAlign: "center" }]}>
            {state.teacher_name ? `Hosted by ${state.teacher_name}` : "Live quiz"}
            {state.mode === "classroom" && state.classroom_name
              ? ` · ${state.classroom_name}`
              : ""}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>{state.total_questions} questions</Text>
            <Text style={styles.metaText}>{formatDuration(state.duration_seconds)} total</Text>
            <Text style={styles.metaText}>{state.participant_count} joined</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <PulseDot color="#B69AFF" />
            <Text style={styles.quizTitle}>Waiting for the teacher to start...</Text>
          </View>
          <Text style={[styles.hintText, { textAlign: "center" }]}>
            You can move between questions freely and change answers until you submit
            or the time runs out.
          </Text>
        </View>
      </FadeIn>
    );
  } else if (state.status === "active" && submitted) {
    // ---------- Submitted, waiting for others ----------
    body = (
      <FadeIn triggerKey="submitted" style={{ gap: 20 }}>
        <View style={[styles.card, styles.centered, { paddingVertical: 28 }]}>
          <Ionicons name="checkmark-done-circle" size={56} color="#4ADE80" />
          <Text style={styles.heading}>Quiz submitted</Text>
          {state.my_score !== null && state.my_score !== undefined ? (
            <Text style={{ color: "#B69AFF", fontSize: 30, fontWeight: "900" }}>
              {state.my_score} / {state.total_questions}
            </Text>
          ) : null}
          <Text style={[styles.subtitle, { textAlign: "center" }]}>
            Your answers are locked. Final ranks and the answer review appear when the
            session ends.
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="time-outline" size={16} color="#AAAAAA" />
            <Text style={styles.metaText}>
              {state.submitted_count} of {state.participant_count} submitted ·{" "}
              {formatDuration(remainingSeconds)} left
            </Text>
          </View>
        </View>
        {board(true)}
      </FadeIn>
    );
  } else if (state.status === "active") {
    // ---------- Self-paced assessment ----------
    const question = questions?.[Math.min(current, (questions?.length ?? 1) - 1)];
    const selected = question ? answers[question.position] : undefined;
    const lastIndex = (questions?.length ?? 1) - 1;

    const main = (
      <View style={{ gap: 16, flex: wide ? 1 : undefined }}>
        {assessmentError && !questions ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>{assessmentError}</Text>
          </View>
        ) : !questions || !question ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color="#B69AFF" />
            <Text style={styles.subtitle}>Loading your questions...</Text>
          </View>
        ) : (
          <>
            <FadeIn triggerKey={question.position} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.questionNumber}>
                  Question {question.number} of {total}
                </Text>
                {selected !== undefined ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Ionicons name="checkmark-circle" size={14} color="#B69AFF" />
                    <Text style={{ color: "#B69AFF", fontSize: 12, fontWeight: "700" }}>
                      Answered
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.quizTitle, { fontSize: 18, lineHeight: 26 }]}>
                {question.question_text}
              </Text>
              {question.options.map((option, i) => (
                <LiveOptionRow
                  key={i}
                  index={i}
                  text={option}
                  selected={selected === i}
                  disabled={locked}
                  onPress={() => handleSelect(question.position, i)}
                />
              ))}
              {selected !== undefined && !locked ? (
                <TouchableOpacity
                  onPress={() => handleClear(question.position)}
                  style={{ alignSelf: "flex-start", flexDirection: "row", gap: 6, alignItems: "center" }}
                  accessibilityRole="button"
                >
                  <Ionicons name="refresh-outline" size={14} color="#AAAAAA" />
                  <Text style={styles.metaText}>Clear answer</Text>
                </TouchableOpacity>
              ) : null}
            </FadeIn>

            <View style={[styles.buttonRow, { justifyContent: "space-between" }]}>
              <TouchableOpacity
                style={[styles.secondaryButton, current === 0 && styles.disabledButton]}
                disabled={current === 0}
                onPress={() => setCurrent((c) => Math.max(0, c - 1))}
                accessibilityRole="button"
              >
                <Ionicons name="chevron-back" size={18} color="#B69AFF" />
                <Text style={styles.secondaryButtonText}>Previous</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.secondaryButton, current >= lastIndex && styles.disabledButton]}
                disabled={current >= lastIndex}
                onPress={() => setCurrent((c) => Math.min(lastIndex, c + 1))}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>
                  {selected === undefined ? "Skip" : "Next"}
                </Text>
                <Ionicons name="chevron-forward" size={18} color="#B69AFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="grid-outline" size={16} color="#B69AFF" />
                <Text style={styles.label}>Questions</Text>
              </View>
              <QuestionNavigator
                count={questions.length}
                current={current}
                answered={(i) => answers[questions[i].position] !== undefined}
                onSelect={setCurrent}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.metaRow}>
                <Text style={styles.metaText}>Total: {total}</Text>
                <Text style={[styles.metaText, { color: "#B69AFF" }]}>
                  Answered: {answeredCount}
                </Text>
                <Text style={styles.metaText}>Unanswered: {unansweredCount}</Text>
              </View>
              {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}
              <TouchableOpacity
                style={[styles.primaryButton, { marginTop: 0 }, locked && styles.disabledButton]}
                disabled={locked}
                onPress={handleSubmit}
                accessibilityRole="button"
              >
                {submitting ? (
                  <ActivityIndicator color="#0B0B0B" />
                ) : (
                  <Ionicons name="paper-plane" size={18} color="#0B0B0B" />
                )}
                <Text style={styles.primaryButtonText}>
                  {submitting ? "Submitting..." : "Submit Quiz"}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    );

    body = (
      <View style={{ gap: 16 }}>
        {/* Sticky-feel summary: title, timer, progress */}
        <View
          style={[
            styles.card,
            {
              gap: 10,
              borderColor: timeUp || remainingSeconds <= 30 ? "#5A2E2E" : "#3B2E5A",
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flexShrink: 1, gap: 4 }}>
              <Text style={[styles.quizTitle, { fontSize: 17 }]} numberOfLines={2}>
                {state.quiz_title}
              </Text>
              <Text style={styles.metaText}>
                {answeredCount} of {total} answered
              </Text>
            </View>
            <TimerBadge seconds={remainingSeconds} />
          </View>
          <ProgressBar value={total > 0 ? answeredCount / total : 0} />
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons
                name={
                  saveError
                    ? "cloud-offline-outline"
                    : pendingSaves > 0
                      ? "cloud-upload-outline"
                      : "cloud-done-outline"
                }
                size={15}
                color={saveError ? "#F87171" : pendingSaves > 0 ? "#AAAAAA" : "#4ADE80"}
              />
              <Text style={styles.metaText}>
                {saveError
                  ? "Not saved"
                  : pendingSaves > 0
                    ? "Saving..."
                    : "All answers saved"}
              </Text>
            </View>
            {!wide ? (
              <TouchableOpacity
                onPress={() => setShowBoard((v) => !v)}
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                accessibilityRole="button"
              >
                <Ionicons name="podium-outline" size={15} color="#B69AFF" />
                <Text style={{ color: "#B69AFF", fontWeight: "700", fontSize: 13 }}>
                  {showBoard ? "Hide leaderboard" : "Leaderboard"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {!connected ? (
          <View style={styles.errorBanner}>
            <Ionicons name="cloud-offline-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>
              Connection lost. Reconnecting... Your saved answers are safe.
            </Text>
          </View>
        ) : null}
        {saveError ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>{saveError}</Text>
          </View>
        ) : null}
        {timeUp ? (
          <View style={styles.errorBanner}>
            <Ionicons name="time-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>
              Time is up. Your saved answers are being submitted automatically...
            </Text>
          </View>
        ) : null}

        {!wide && showBoard ? board(true) : null}

        <View
          style={{
            flexDirection: wide ? "row" : "column",
            gap: 20,
            alignItems: wide ? "flex-start" : "stretch",
          }}
        >
          {main}
          {wide ? <View style={{ width: 340 }}>{board(true)}</View> : null}
        </View>
      </View>
    );
  } else if (state.status === "completed") {
    // ---------- Results ----------
    body = (
      <FadeIn triggerKey="completed" style={{ gap: 20 }}>
        <View style={styles.headingContainer}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="trophy-outline" size={22} color="#F5C451" />
            <Text style={styles.heading}>{state.quiz_title}</Text>
          </View>
          <Text style={styles.subtitle}>Assessment completed · Final results</Text>
        </View>
        {results ? (
          <SessionResultsView results={results} asTeacher={false} />
        ) : resultsError ? (
          <Text style={styles.errorText}>{resultsError}</Text>
        ) : (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color="#B69AFF" />
          </View>
        )}
      </FadeIn>
    );
  } else {
    body = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="close-circle-outline" size={30} color="#AAAAAA" />
        <Text style={styles.sectionHeading}>{state.quiz_title}</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          The teacher cancelled this session.
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.container, wide && { maxWidth: 1240 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.rowBetween}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={goHome}
            accessibilityRole="button"
          >
            <Ionicons name="arrow-back" size={18} color="#B69AFF" />
            <Text style={styles.secondaryButtonText}>Home</Text>
          </TouchableOpacity>
          {state ? <SessionStatusBadge status={state.status} /> : null}
        </View>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}
