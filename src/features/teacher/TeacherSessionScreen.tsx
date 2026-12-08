// Teacher live session: waiting lobby -> live monitoring -> results.
// Students work through the assessment independently; the teacher only
// starts it and may end it early. The server enforces the deadline.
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

import LiveLeaderboard from "@/components/live/LiveLeaderboard";
import { FadeIn, ProgressBar, PulseDot } from "@/components/live/motion";
import SessionResultsView from "@/components/live/SessionResultsView";
import SessionStatusBadge from "@/components/live/SessionStatusBadge";
import TimerBadge from "@/components/live/TimerBadge";
import { styles } from "@/features/teacher/generate.styles";
import { useLiveSession } from "@/hooks/use-live-session";
import { confirmAction } from "@/lib/confirm";
import { applyParticipantUpdate } from "@/lib/live-leaderboard";
import { shareCodeLabel, shareRoomCode } from "@/lib/share-code";
import { formatDuration, sessionService } from "@/services/session.service";
import type {
  LiveLeaderboardEntry,
  LiveParticipantUpdate,
  SessionParticipant,
  SessionResults,
} from "@/types/session.types";

function StatCard({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string | number;
}) {
  return (
    <View style={[styles.quizCard, { flexGrow: 1, minWidth: 130 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name={icon} size={15} color="#B69AFF" />
        <Text style={styles.metaText}>{label}</Text>
      </View>
      <Text style={styles.heading}>{value}</Text>
    </View>
  );
}

export default function TeacherSessionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= 1100;

  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardEntry[]>([]);
  const [results, setResults] = useState<SessionResults | null>(null);
  const [resultsError, setResultsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);

  const fetchExtras = useCallback(
    () =>
      id
        ? Promise.all([
            sessionService
              .listParticipants(id)
              .then(setParticipants)
              .catch(() => undefined),
            sessionService
              .getLeaderboard(id)
              .then(setLeaderboard)
              .catch(() => undefined),
          ])
        : Promise.resolve(),
    [id],
  );

  // Leaderboard rows pushed over the WebSocket are merged locally.
  const onParticipant = useCallback(
    (update: LiveParticipantUpdate) => setLeaderboard((prev) => applyParticipantUpdate(prev, update)),
    [],
  );

  const { state, loading, error, connected, refresh, remainingSeconds, timeUp } =
    useLiveSession(id, { asTeacher: true, onRefresh: fetchExtras, onParticipant });

  const status = state?.status;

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

  // Runs one action at a time (prevents repeated start/end requests).
  const runAction = async (name: string, action: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(name);
    setActionError("");
    setMessage("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const handleStart = () => {
    if (!id) return;
    void runAction("start", () => sessionService.startSession(id));
  };

  const handleEnd = async () => {
    if (!id || !state) return;
    const waiting = state.status === "waiting";
    const confirmed = await confirmAction(
      waiting ? "Cancel session?" : "End assessment now?",
      waiting
        ? "Students in the lobby will be notified that the session was cancelled."
        : "Every student who has not submitted will be finalized with their saved answers, and results will be calculated.",
      waiting ? "Cancel Session" : "End Assessment",
    );
    if (!confirmed) return;
    void runAction("end", () => sessionService.endSession(id));
  };

  const handleShare = async () => {
    if (!state) return;
    const result = await shareRoomCode(state.room_code, state.quiz_title);
    if (result === "copied") setMessage(`Room code ${state.room_code} copied.`);
    if (result === "failed") setMessage("Could not copy the code. Please copy it manually.");
  };

  const header = (
    <View style={styles.rowBetween}>
      <TouchableOpacity
        style={styles.secondaryButton}
        onPress={() => router.replace("/(teacher)/sessions" as never)}
        accessibilityRole="button"
      >
        <Ionicons name="arrow-back" size={18} color="#B69AFF" />
        <Text style={styles.secondaryButtonText}>Live Sessions</Text>
      </TouchableOpacity>
      {state ? <SessionStatusBadge status={state.status} /> : null}
    </View>
  );

  const banners = (
    <>
      {!connected && state ? (
        <View style={styles.errorBanner}>
          <Ionicons name="cloud-offline-outline" size={20} color="#F87171" />
          <Text style={[styles.errorText, { flexShrink: 1 }]}>
            Connection lost. Reconnecting...
          </Text>
        </View>
      ) : null}
      {message ? (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle-outline" size={20} color="#4ADE80" />
          <Text style={styles.successText}>{message}</Text>
        </View>
      ) : null}
      {actionError ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
          <Text style={[styles.errorText, { flexShrink: 1 }]}>{actionError}</Text>
        </View>
      ) : null}
    </>
  );

  const modeLabel = state
    ? state.mode === "classroom"
      ? `Classroom: ${state.classroom_name ?? "deleted"}`
      : "Open session"
    : "";

  let body;

  if (loading && !state) {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading session...</Text>
      </View>
    );
  } else if (!state) {
    body = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>
          {error || "Session not found."}
        </Text>
      </View>
    );
  } else if (state.status === "waiting") {
    // ---------- Waiting lobby ----------
    body = (
      <FadeIn triggerKey="waiting" style={{ gap: 24 }}>
        <View style={styles.headingContainer}>
          <Text style={styles.heading}>{state.quiz_title}</Text>
          <Text style={styles.subtitle}>
            {modeLabel} · {state.total_questions} questions ·{" "}
            {formatDuration(state.duration_seconds)} total
          </Text>
        </View>
        {banners}

        <View
          style={[
            styles.card,
            {
              alignItems: "center",
              borderColor: "#3B2E5A",
              shadowColor: "#B69AFF",
              shadowOpacity: 0.25,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 0 },
              elevation: 6,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="key-outline" size={16} color="#B69AFF" />
            <Text style={styles.label}>Room Code</Text>
          </View>
          <Text
            selectable
            style={{ color: "#B69AFF", fontSize: 46, fontWeight: "900", letterSpacing: 10 }}
          >
            {state.room_code}
          </Text>
          <Text style={[styles.hintText, { textAlign: "center" }]}>
            Students enter this code under &quot;Join a Live Quiz&quot;.
          </Text>
          <TouchableOpacity style={styles.secondaryButton} onPress={handleShare}>
            <Ionicons name="copy-outline" size={16} color="#B69AFF" />
            <Text style={styles.secondaryButtonText}>{shareCodeLabel}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="people-outline" size={18} color="#B69AFF" />
              <Text style={styles.sectionHeading}>
                Joined Students ({state.participant_count})
              </Text>
            </View>
            <PulseDot color="#B69AFF" />
          </View>
          {participants.length === 0 ? (
            <Text style={styles.subtitle}>Waiting for students to join...</Text>
          ) : (
            <View style={styles.buttonRow}>
              {participants.map((p) => (
                <View
                  key={p.student_id}
                  style={[styles.badge, { flexDirection: "row", alignItems: "center", gap: 6 }]}
                >
                  <Ionicons name="person-circle-outline" size={14} color="#B69AFF" />
                  <Text style={styles.badgeText}>{p.display_name}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.primaryButton,
            (busy !== null || state.participant_count === 0) && styles.disabledButton,
          ]}
          disabled={busy !== null || state.participant_count === 0}
          onPress={handleStart}
          accessibilityRole="button"
        >
          {busy === "start" ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name="play" size={20} color="#0B0B0B" />
          )}
          <Text style={styles.primaryButtonText}>
            {state.participant_count === 0 ? "Waiting for Students..." : "Start Assessment"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.dangerButton, busy !== null && styles.disabledButton]}
          disabled={busy !== null}
          onPress={handleEnd}
          accessibilityRole="button"
        >
          <Ionicons name="close-circle-outline" size={18} color="#F87171" />
          <Text style={styles.dangerButtonText}>Cancel Session</Text>
        </TouchableOpacity>
      </FadeIn>
    );
  } else if (state.status === "active") {
    // ---------- Live monitoring ----------
    const attempting = state.participant_count - state.submitted_count;
    const elapsed =
      state.duration_seconds > 0 ? 1 - remainingSeconds / state.duration_seconds : 1;

    const monitor = (
      <View style={{ gap: 16, flex: wide ? 1 : undefined }}>
        <View style={styles.buttonRow}>
          <StatCard icon="people-outline" label="Joined" value={state.participant_count} />
          <StatCard icon="create-outline" label="Attempting" value={attempting} />
          <StatCard icon="checkmark-done-outline" label="Submitted" value={state.submitted_count} />
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Time elapsed</Text>
            <Text style={styles.metaText}>
              {formatDuration(state.duration_seconds)} total
            </Text>
          </View>
          <ProgressBar value={elapsed} color={remainingSeconds <= 30 ? "#F87171" : "#B69AFF"} />
          {timeUp ? (
            <Text style={styles.hintText}>
              Time is up. Finalizing remaining students...
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.dangerButton, busy !== null && styles.disabledButton]}
          disabled={busy !== null}
          onPress={handleEnd}
          accessibilityRole="button"
        >
          {busy === "end" ? (
            <ActivityIndicator color="#F87171" />
          ) : (
            <Ionicons name="stop-circle-outline" size={18} color="#F87171" />
          )}
          <Text style={styles.dangerButtonText}>End Assessment</Text>
        </TouchableOpacity>
      </View>
    );

    const board = (
      <View style={wide ? { width: 380 } : undefined}>
        <LiveLeaderboard
          entries={leaderboard}
          totalQuestions={state.total_questions}
          live
          title="Student Progress"
        />
      </View>
    );

    body = (
      <FadeIn triggerKey="active" style={{ gap: 20 }}>
        <View style={styles.rowBetween}>
          <View style={[styles.headingContainer, { flexShrink: 1 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <PulseDot />
              <Text style={{ color: "#4ADE80", fontWeight: "800", fontSize: 12 }}>
                LIVE
              </Text>
            </View>
            <Text style={styles.heading}>{state.quiz_title}</Text>
            <Text style={styles.subtitle}>
              Room {state.room_code} · {modeLabel} · {state.total_questions} questions
            </Text>
          </View>
          <TimerBadge seconds={remainingSeconds} />
        </View>
        {banners}
        <View
          style={{
            flexDirection: wide ? "row" : "column",
            gap: 20,
            alignItems: wide ? "flex-start" : "stretch",
          }}
        >
          {monitor}
          {board}
        </View>
      </FadeIn>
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
          <SessionResultsView results={results} asTeacher />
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
        <Text style={styles.subtitle}>This session was cancelled.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.container, wide && { maxWidth: 1240 }]}
    >
      {header}
      {body}
    </ScrollView>
  );
}
