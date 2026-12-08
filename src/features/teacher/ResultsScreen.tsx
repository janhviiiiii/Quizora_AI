// Teacher "Results & Analytics" with three scopes:
//   Overview      — all completed sessions (classroom filter), quiz comparison
//   Quiz-wise     — every completed session of one quiz
//   Session-wise  — one completed session, per-student drill-down
// Data is loaded once (RLS: teacher's own sessions only) and every filter is
// applied on the client, so switching views is instant.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import BarChart from "@/components/analytics/BarChart";
import { SegmentedTabs, SelectField, type SelectOption } from "@/components/analytics/Controls";
import QuestionStatsList from "@/components/analytics/QuestionStatsList";
import AnswerReview from "@/components/live/AnswerReview";
import { ProgressBar } from "@/components/live/motion";
import RefreshButton from "@/components/RefreshButton";
import { exportCsv, safeFileName, toCsv } from "@/lib/csv";
import { setPracticeRequest } from "@/lib/practice-focus";
import StatTile from "@/components/teacher/StatTile";
import { capitalize } from "@/features/quiz/quiz.validation";
import { ATTENTION_THRESHOLD, analyticsService as A } from "@/services/analytics.service";
import { formatDuration, formatTimeTaken } from "@/services/session.service";
import type {
  AnalyticsDataset,
  AnalyticsSession,
  AnalyticsView,
  ClassroomFilter,
  QuestionStat,
  StudentStat,
} from "@/types/analytics.types";

const C = {
  bg: "#0B0B0B",
  card: "#171717",
  surface: "#1F1F1F",
  border: "#292929",
  text: "#FFFFFF",
  muted: "#AAAAAA",
  faint: "#808080",
  primary: "#B69AFF",
  success: "#4ADE80",
  warning: "#FBBF24",
  danger: "#F87171",
};

const fmtPct = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : `${Math.round(n)}%`;

function fmtDate(value: string | null, withTime = true) {
  if (!value) return "Date unavailable";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

const placeLabel = (s: AnalyticsSession) => s.classroomName ?? "Open session";

// Status color by score band; always shown next to the number.
function bandColor(percent: number) {
  if (percent >= 75) return C.success;
  if (percent >= ATTENTION_THRESHOLD) return C.warning;
  return C.danger;
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function Panel({
  title,
  icon,
  subtitle,
  right,
  fill,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  subtitle?: string;
  right?: ReactNode;
  /** Share a row's width equally (side-by-side layouts). Stacked panels keep
   *  their natural height: flex in a scrolling column squashes them on Android. */
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        ...(fill ? { flex: 1, minWidth: 0 } : null),
        backgroundColor: C.card,
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: 16,
        padding: 18,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            backgroundColor: "#2A203B",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name={icon} size={17} color={C.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: "800" }}>{title}</Text>
          {subtitle ? <Text style={{ color: C.faint, fontSize: 12 }}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19, paddingVertical: 6 }}>{text}</Text>;
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8}>
      <Text style={{ color: C.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function StudentRows({ list, empty }: { list: StudentStat[]; empty: string }) {
  if (list.length === 0) return <EmptyLine text={empty} />;
  return (
    <View style={{ gap: 12 }}>
      {list.map((s, i) => (
        <View key={s.studentId} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text style={{ color: C.faint, fontSize: 13, fontWeight: "800", width: 18 }}>{i + 1}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
                {s.name}
              </Text>
              <Text style={{ color: C.faint, fontSize: 12 }}>
                {s.attempts} {s.attempts === 1 ? "attempt" : "attempts"} · best {fmtPct(s.highestPercent)}
              </Text>
            </View>
            <Text style={{ color: C.text, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
              {fmtPct(s.averagePercent)}
            </Text>
          </View>
          <View style={{ paddingLeft: 28 }}>
            <ProgressBar value={s.averagePercent / 100} color={bandColor(s.averagePercent)} height={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

function StudentsPanel({
  top,
  attention,
  fill,
}: {
  top: StudentStat[];
  attention: StudentStat[];
  fill?: boolean;
}) {
  return (
    <Panel title="Students" icon="school-outline" subtitle="Average score in the selected scope" fill={fill}>
      <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1 }}>TOP PERFORMERS</Text>
      <StudentRows list={top} empty="No completed attempts in this scope." />
      <View style={{ height: 1, backgroundColor: C.border }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name="alert-circle-outline" size={14} color={C.danger} />
        <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800", letterSpacing: 1 }}>
          NEEDS ATTENTION (BELOW {ATTENTION_THRESHOLD}%)
        </Text>
      </View>
      <StudentRows list={attention} empty={`No students are averaging below ${ATTENTION_THRESHOLD}% here.`} />
    </Panel>
  );
}

function QuestionsPanel({
  stats,
  scopeLabel,
  onPractice,
  fill,
}: {
  stats: QuestionStat[];
  scopeLabel: string;
  onPractice: (missed: QuestionStat[]) => void;
  fill?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const missed = stats.filter((q) => q.correctRate < 100);
  const items = showAll ? stats : missed.slice(0, 8);
  const practice =
    missed.length > 0 ? (
      <Pressable
        onPress={() => onPractice(missed)}
        accessibilityRole="button"
        accessibilityHint="Opens the AI generator prefilled with these questions. Nothing is generated until you press Generate."
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: "#B69AFF66",
          backgroundColor: pressed ? "#2A203B" : "#211A2E",
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: C.primary,
          }}
        >
          <Ionicons name="sparkles" size={18} color="#17121F" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: "800", fontSize: 15 }}>Create AI practice quiz</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>
            Targets {Math.min(missed.length, 10)} missed{" "}
            {Math.min(missed.length, 10) === 1 ? "question" : "questions"} · you review before generating
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.primary} />
      </Pressable>
    ) : null;
  return (
    <Panel
      fill={fill}
      title={showAll ? "Question-wise performance" : "Most-missed questions"}
      icon="help-buoy-outline"
      subtitle={
        showAll
          ? `All ${stats.length} questions in ${scopeLabel}, lowest correct rate first`
          : `Questions below 100% correct in ${scopeLabel}`
      }
      right={
        stats.length > 0 ? (
          <LinkButton label={showAll ? "Missed only" : "All questions"} onPress={() => setShowAll((v) => !v)} />
        ) : null
      }
    >
      <QuestionStatsList
        items={items}
        emptyText={
          stats.length === 0
            ? "No question data for this scope."
            : "Every question was answered correctly by every student."
        }
      />
      {practice}
    </Panel>
  );
}

function SessionList({
  sessions,
  ds,
  onOpen,
  showQuiz = true,
}: {
  sessions: AnalyticsSession[];
  ds: AnalyticsDataset;
  onOpen: (id: string) => void;
  showQuiz?: boolean;
}) {
  if (sessions.length === 0) return <EmptyLine text="No completed sessions in this scope." />;
  return (
    <View style={{ gap: 8 }}>
      {sessions.map((s) => {
        const att = A.attemptsFor(ds, new Set([s.id]));
        const avg = A.summarize([s], att).averagePercent;
        return (
          <Pressable
            key={s.id}
            onPress={() => onOpen(s.id)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: C.border,
              backgroundColor: C.surface,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
                {showQuiz ? s.quizTitle : fmtDate(s.endedAt)}
              </Text>
              <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>
                {placeLabel(s)} · {att.length} {att.length === 1 ? "student" : "students"}
                {showQuiz ? ` · ${fmtDate(s.endedAt)}` : ""}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: C.text, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{fmtPct(avg)}</Text>
              <Text style={{ color: C.faint, fontSize: 11 }}>avg</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.faint} />
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function ResultsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;

  const [ds, setDs] = useState<AnalyticsDataset | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<AnalyticsView>("overview");
  const [classroom, setClassroom] = useState<ClassroomFilter>("all");
  const [quizSel, setQuizSel] = useState<string | null>(null);
  const [sessionSel, setSessionSel] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const fetchAll = useCallback(
    () =>
      A.loadDataset()
        .then((data) => {
          setDs(data);
          setError("");
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Unable to load analytics.")),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchAll();
    }, [fetchAll]),
  );

  // ----- Filter options (from real records) -----
  const classroomOptions: SelectOption[] = useMemo(() => {
    if (!ds) return [];
    return [
      { value: "all", label: "All classrooms" },
      ...(ds.hasOpenSessions ? [{ value: "open", label: "Open sessions (no classroom)" }] : []),
      ...ds.classrooms.map((c) => ({ value: c.id, label: c.name })),
    ];
  }, [ds]);

  const classroomSessions = useMemo(() => (ds ? A.scopeSessions(ds, { classroom }) : []), [ds, classroom]);

  const quizOptions: SelectOption[] = useMemo(() => {
    if (!ds) return [];
    const counts = new Map<string, number>();
    for (const s of classroomSessions) counts.set(s.quizKey, (counts.get(s.quizKey) ?? 0) + 1);
    return ds.quizzes
      .filter((q) => counts.has(q.key))
      .map((q) => ({
        value: q.key,
        label: q.title,
        hint: `${counts.get(q.key)} completed ${counts.get(q.key) === 1 ? "session" : "sessions"}`,
      }));
  }, [ds, classroomSessions]);

  // Effective selections: fall back to a valid option instead of showing
  // unrelated data when a filter change invalidates the previous choice.
  const quiz =
    view === "quiz"
      ? quizOptions.find((o) => o.value === quizSel)?.value ?? quizOptions[0]?.value ?? null
      : quizOptions.find((o) => o.value === quizSel)?.value ?? null;

  const sessionChoices = useMemo(
    () => (ds ? A.scopeSessions(ds, { classroom, quiz: view === "session" ? quiz : null }) : []),
    [ds, classroom, quiz, view],
  );
  const sessionOptions: SelectOption[] = sessionChoices.map((s) => ({
    value: s.id,
    label: `${s.quizTitle} · ${fmtDate(s.endedAt, false)}`,
    hint: `${placeLabel(s)} · ${fmtDate(s.endedAt)}`,
  }));
  const session =
    sessionChoices.find((s) => s.id === sessionSel) ?? (view === "session" ? sessionChoices[0] : undefined);

  const resetFilters = () => {
    setClassroom("all");
    setQuizSel(null);
    setSessionSel(null);
    setExpanded(null);
  };
  const openQuiz = (key: string) => {
    setQuizSel(key);
    setView("quiz");
  };
  const openSession = (id: string) => {
    // Keep the quiz filter consistent with the opened session.
    setQuizSel(ds?.sessions.find((s) => s.id === id)?.quizKey ?? null);
    setSessionSel(id);
    setExpanded(null);
    setView("session");
  };

  const filtersActive = classroom !== "all" || quizSel !== null || sessionSel !== null;

  // ----- AI practice quiz from missed questions -----
  const startPractice = (quizKey: string, sourceTitle: string, missed: QuestionStat[]) => {
    const meta = ds?.quizzes.find((q) => q.key === quizKey);
    const difficulty = (["easy", "medium", "hard"] as const).find((d) => d === meta?.difficulty) ?? "medium";
    const token = setPracticeRequest({
      sourceTitle,
      topic: meta?.topic || sourceTitle,
      difficulty,
      // Already sorted by lowest correct rate: the weakest concepts first.
      items: missed.map((q) => ({
        text: q.text,
        correctAnswer: q.options[q.correctAnswer] ?? "",
        correctRate: q.correctRate,
      })),
    });
    router.push(`/(teacher)/generate?practice=${token}` as never);
  };

  // ----- CSV export -----
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const handleExport = async (
    name: string,
    data: { header: string[]; rows: (string | number | null)[][] },
  ) => {
    const result = await exportCsv(safeFileName(name), toCsv(data.header, data.rows));
    setNotice(
      result === "failed"
        ? { ok: false, text: "Could not export the CSV. Please try again." }
        : {
            ok: true,
            text:
              result === "downloaded"
                ? `Downloaded ${data.rows.length} ${data.rows.length === 1 ? "row" : "rows"} as CSV.`
                : "CSV ready to share.",
          },
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: wide ? 32 : 16, paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ width: "100%", maxWidth: 1320, alignSelf: "center", gap: 18 }}>
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flexShrink: 1, gap: 4 }}>
            <Text style={{ color: C.text, fontSize: wide ? 26 : 22, fontWeight: "900" }}>Results & Analytics</Text>
            <Text style={{ color: C.muted, fontSize: 14 }}>
              Monitor assessment results and student performance.
            </Text>
          </View>
          <RefreshButton onRefresh={fetchAll} iconOnly={!wide} />
        </View>

        <SegmentedTabs<AnalyticsView>
          value={view}
          onChange={setView}
          options={[
            { value: "overview", label: "Overview", icon: "grid-outline" },
            { value: "quiz", label: "Quiz-wise", icon: "book-outline" },
            { value: "session", label: "Session-wise", icon: "time-outline" },
          ]}
        />

        {/* Filters */}
        {ds ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "flex-end",
              gap: 12,
              padding: 14,
              borderRadius: 16,
              backgroundColor: "#121212",
              borderWidth: 1,
              borderColor: C.border,
            }}
          >
            <SelectField
              label="Classroom"
              value={classroom}
              options={classroomOptions}
              onChange={(v) => {
                setClassroom(v);
                setExpanded(null);
              }}
            />
            {view !== "overview" ? (
              <SelectField
                label="Quiz"
                value={view === "session" ? (quiz ?? "__all") : quiz}
                options={view === "session" ? [{ value: "__all", label: "All quizzes" }, ...quizOptions] : quizOptions}
                onChange={(v) => {
                  setQuizSel(v === "__all" ? null : v);
                  setSessionSel(null);
                  setExpanded(null);
                }}
              />
            ) : null}
            {view === "session" ? (
              <SelectField
                label="Session"
                value={session?.id ?? null}
                options={sessionOptions}
                onChange={(v) => {
                  setSessionSel(v);
                  setExpanded(null);
                }}
              />
            ) : null}
            {filtersActive ? (
              <Pressable
                onPress={resetFilters}
                accessibilityRole="button"
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                }}
              >
                <Ionicons name="refresh-outline" size={16} color={C.primary} />
                <Text style={{ color: C.primary, fontWeight: "700" }}>Reset filters</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {error ? (
          <View
            style={{
              flexDirection: "row",
              gap: 10,
              alignItems: "center",
              padding: 14,
              borderRadius: 12,
              backgroundColor: "#321B1B",
              borderWidth: 1,
              borderColor: "#5A2A2A",
            }}
          >
            <Ionicons name="alert-circle-outline" size={20} color={C.danger} />
            <Text style={{ color: C.danger, flexShrink: 1 }}>{error}</Text>
          </View>
        ) : null}

        {notice ? (
          <Pressable
            onPress={() => setNotice(null)}
            accessibilityRole="alert"
            style={{
              flexDirection: "row",
              gap: 10,
              alignItems: "center",
              padding: 12,
              borderRadius: 12,
              backgroundColor: notice.ok ? "#14291D" : "#321B1B",
              borderWidth: 1,
              borderColor: notice.ok ? "#2F5A3F" : "#5A2A2A",
            }}
          >
            <Ionicons
              name={notice.ok ? "checkmark-circle-outline" : "alert-circle-outline"}
              size={18}
              color={notice.ok ? C.success : C.danger}
            />
            <Text style={{ color: notice.ok ? C.success : C.danger, flex: 1 }}>{notice.text}</Text>
            <Ionicons name="close" size={16} color={C.faint} />
          </Pressable>
        ) : null}

        {!ds && !error ? (
          <View style={{ paddingVertical: 60, alignItems: "center" }}>
            <ActivityIndicator size="large" color={C.primary} />
          </View>
        ) : null}

        {ds && ds.sessions.length === 0 ? (
          <Panel title="No results yet" icon="bar-chart-outline">
            <EmptyLine text="Analytics appear here after you complete a live quiz session." />
          </Panel>
        ) : null}

        {ds && ds.sessions.length > 0 && view === "overview" ? (
          <OverviewView ds={ds} sessions={classroomSessions} wide={wide} onOpenQuiz={openQuiz} onOpenSession={openSession} />
        ) : null}

        {ds && ds.sessions.length > 0 && view === "quiz" ? (
          quiz ? (
            <QuizView
              ds={ds}
              quizKey={quiz}
              classroom={classroom}
              wide={wide}
              onOpenSession={openSession}
              onPractice={startPractice}
              onExport={(n, d) => void handleExport(n, d)}
            />
          ) : (
            <Panel title="No quizzes" icon="book-outline">
              <EmptyLine text="No completed quizzes match the selected classroom." />
            </Panel>
          )
        ) : null}

        {ds && ds.sessions.length > 0 && view === "session" ? (
          session ? (
            <SessionView
              ds={ds}
              session={session}
              wide={wide}
              expanded={expanded}
              onToggle={(id) => setExpanded((cur) => (cur === id ? null : id))}
              onOpenFull={() => router.push(`/(teacher)/session/${session.id}` as never)}
              onPractice={startPractice}
              onExport={(n, d) => void handleExport(n, d)}
            />
          ) : (
            <Panel title="No sessions" icon="time-outline">
              <EmptyLine text="No completed sessions match the selected filters." />
            </Panel>
          )
        ) : null}

        {ds?.truncated ? (
          <Text style={{ color: C.faint, fontSize: 12, textAlign: "center" }}>
            Showing your 100 most recent completed sessions.
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function OverviewView({
  ds,
  sessions,
  wide,
  onOpenQuiz,
  onOpenSession,
}: {
  ds: AnalyticsDataset;
  sessions: AnalyticsSession[];
  wide: boolean;
  onOpenQuiz: (key: string) => void;
  onOpenSession: (id: string) => void;
}) {
  const ids = new Set(sessions.map((s) => s.id));
  const attempts = A.attemptsFor(ds, ids);
  const sum = A.summarize(sessions, attempts);
  const dist = A.distribution(attempts);
  const quizzes = A.quizPerformance(ds, sessions);
  const { top, attention } = A.topAndAttention(attempts);
  const row = { flexDirection: wide ? ("row" as const) : ("column" as const), gap: 16 };
  const total = attempts.length;

  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <StatTile label="Completed sessions" value={sum.sessions} icon="checkmark-done-outline" />
        <StatTile label="Unique students" value={sum.uniqueStudents} icon="person-outline" tint="#2DD4BF" />
        <StatTile label="Total attempts" value={sum.attempts} icon="people-outline" tint="#60A5FA" />
        <StatTile label="Average score" value={fmtPct(sum.averagePercent)} icon="stats-chart-outline" tint="#F472B6" />
      </View>

      <View style={row}>
        <Panel fill={wide} title="Quiz performance" icon="book-outline" subtitle="Average score per quiz · tap to analyse">
          {quizzes.length === 0 ? (
            <EmptyLine text="No completed quizzes in this scope." />
          ) : (
            <View style={{ gap: 10 }}>
              {quizzes.map((q) => (
                <Pressable
                  key={q.key}
                  onPress={() => onOpenQuiz(q.key)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    gap: 8,
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: C.border,
                    backgroundColor: C.surface,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
                        {q.title}
                      </Text>
                      <Text style={{ color: C.faint, fontSize: 12 }}>
                        {q.sessions} {q.sessions === 1 ? "session" : "sessions"} · {q.attempts}{" "}
                        {q.attempts === 1 ? "attempt" : "attempts"}
                      </Text>
                    </View>
                    <Text style={{ color: C.text, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
                      {fmtPct(q.averagePercent)}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={C.faint} />
                  </View>
                  {q.averagePercent !== null ? (
                    <ProgressBar value={q.averagePercent / 100} color={bandColor(q.averagePercent)} height={5} />
                  ) : null}
                </Pressable>
              ))}
            </View>
          )}
        </Panel>

        <Panel fill={wide} title="Score distribution" icon="bar-chart-outline" subtitle="Attempts per score range">
          <BarChart
            data={dist.map((b) => ({
              key: b.label,
              label: b.label,
              value: b.count,
              detail: `${b.label}: ${b.count} ${b.count === 1 ? "attempt" : "attempts"}${
                total ? ` (${Math.round((b.count / total) * 100)}%)` : ""
              }`,
            }))}
            emptyHint="No scores yet."
            defaultDetail={`${total} ${total === 1 ? "attempt" : "attempts"} · hover or tap a bar`}
          />
        </Panel>
      </View>

      <View style={row}>
        <StudentsPanel top={top} attention={attention} fill={wide} />
        <Panel fill={wide} title="Recent completed sessions" icon="time-outline" subtitle="Tap a session for its analytics">
          <SessionList sessions={sessions.slice(0, 6)} ds={ds} onOpen={onOpenSession} />
        </Panel>
      </View>
    </>
  );
}

function QuizView({
  ds,
  quizKey,
  classroom,
  wide,
  onOpenSession,
  onPractice,
  onExport,
}: {
  ds: AnalyticsDataset;
  quizKey: string;
  classroom: ClassroomFilter;
  wide: boolean;
  onOpenSession: (id: string) => void;
  onPractice: (quizKey: string, sourceTitle: string, missed: QuestionStat[]) => void;
  onExport: (fileName: string, csv: { header: string[]; rows: (string | number | null)[][] }) => void;
}) {
  const meta = ds.quizzes.find((q) => q.key === quizKey);
  const sessions = A.scopeSessions(ds, { classroom, quiz: quizKey });
  const attempts = A.attemptsFor(ds, new Set(sessions.map((s) => s.id)));
  const sum = A.summarize(sessions, attempts);
  const stats = A.questionStats(ds, sessions);
  const { top, attention } = A.topAndAttention(attempts);
  const row = { flexDirection: wide ? ("row" as const) : ("column" as const), gap: 16 };

  return (
    <>
      <View
        style={{
          padding: 18,
          borderRadius: 16,
          backgroundColor: "#16121F",
          borderWidth: 1,
          borderColor: "#3A2F55",
          gap: 6,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ flex: 1, color: C.text, fontSize: 20, fontWeight: "900" }}>{meta?.title ?? "Quiz"}</Text>
          <ExportButton
            disabled={attempts.length === 0}
            onPress={() => onExport(`${meta?.title ?? "quiz"}-all-attempts`, A.attemptsCsv(ds, sessions))}
          />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {meta?.topic ? <Chip icon="pricetag-outline" text={meta.topic} /> : null}
          {meta?.difficulty ? <Chip icon="speedometer-outline" text={capitalize(meta.difficulty)} /> : null}
          <Chip icon="layers-outline" text={`${sum.sessions} ${sum.sessions === 1 ? "session" : "sessions"}`} />
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <StatTile label="Unique participants" value={sum.uniqueStudents} icon="person-outline" tint="#2DD4BF" />
        <StatTile label="Total attempts" value={sum.attempts} icon="people-outline" tint="#60A5FA" />
        <StatTile label="Average score" value={fmtPct(sum.averagePercent)} icon="stats-chart-outline" tint="#F472B6" />
        <StatTile label="Highest" value={fmtPct(sum.highestPercent)} icon="trending-up-outline" tint={C.success} />
        <StatTile label="Lowest" value={fmtPct(sum.lowestPercent)} icon="trending-down-outline" tint={C.danger} />
      </View>

      <View style={row}>
        <QuestionsPanel
          fill={wide}
          key={quizKey + classroom}
          stats={stats}
          scopeLabel="this quiz"
          onPractice={(missed) => onPractice(quizKey, meta?.title ?? "Quiz", missed)}
        />
        <StudentsPanel top={top} attention={attention} fill={wide} />
      </View>

      <Panel title="Sessions of this quiz" icon="time-outline" subtitle="Each session keeps its own results">
        <SessionList sessions={sessions} ds={ds} onOpen={onOpenSession} showQuiz={false} />
      </Panel>
    </>
  );
}

function SessionView({
  ds,
  session,
  wide,
  expanded,
  onToggle,
  onOpenFull,
  onPractice,
  onExport,
}: {
  ds: AnalyticsDataset;
  session: AnalyticsSession;
  wide: boolean;
  expanded: string | null;
  onToggle: (studentId: string) => void;
  onOpenFull: () => void;
  onPractice: (quizKey: string, sourceTitle: string, missed: QuestionStat[]) => void;
  onExport: (fileName: string, csv: { header: string[]; rows: (string | number | null)[][] }) => void;
}) {
  const attempts = A.attemptsFor(ds, new Set([session.id]));
  const sum = A.summarize([session], attempts);
  const stats = A.questionStats(ds, [session]);
  const results = A.sessionStudentResults(ds, session);
  const row = { flexDirection: wide ? ("row" as const) : ("column" as const), gap: 16 };

  return (
    <>
      <View
        style={{
          padding: 18,
          borderRadius: 16,
          backgroundColor: "#16121F",
          borderWidth: 1,
          borderColor: "#3A2F55",
          gap: 8,
        }}
      >
        {/* Phones: title gets its own full-width line; actions sit below it. */}
        <View
          style={{
            flexDirection: wide ? "row" : "column",
            alignItems: wide ? "center" : "stretch",
            gap: wide ? 12 : 10,
          }}
        >
          <Text
            style={{ flex: wide ? 1 : undefined, color: C.text, fontSize: 20, fontWeight: "900" }}
            numberOfLines={2}
          >
            {session.quizTitle}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <ExportButton
              disabled={attempts.length === 0}
              onPress={() =>
                onExport(
                  `${session.quizTitle}-${(session.endedAt ?? "").slice(0, 10)}-results`,
                  A.sessionCsv(ds, session),
                )
              }
            />
            <LinkButton label="Full results →" onPress={onOpenFull} />
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip icon={session.classroomId ? "people-outline" : "globe-outline"} text={placeLabel(session)} />
          <Chip icon="calendar-outline" text={fmtDate(session.startedAt ?? session.endedAt)} />
          <Chip
            icon="hourglass-outline"
            text={session.durationSeconds ? formatDuration(session.durationSeconds) : "Duration unavailable"}
          />
          <Chip icon="help-circle-outline" text={`${session.totalQuestions} questions`} />
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <StatTile label="Participants" value={sum.attempts} icon="people-outline" tint="#60A5FA" />
        <StatTile label="Average score" value={fmtPct(sum.averagePercent)} icon="stats-chart-outline" tint="#F472B6" />
        <StatTile label="Highest" value={fmtPct(sum.highestPercent)} icon="trending-up-outline" tint={C.success} />
        <StatTile label="Lowest" value={fmtPct(sum.lowestPercent)} icon="trending-down-outline" tint={C.danger} />
      </View>

      <View style={row}>
        <QuestionsPanel
          fill={wide}
          key={session.id}
          stats={stats}
          scopeLabel="this session"
          onPractice={(missed) => onPractice(session.quizKey, session.quizTitle, missed)}
        />

        <Panel
          fill={wide}
          title="Student results"
          icon="podium-outline"
          subtitle="Ranked by score, then time taken · tap to review answers"
        >
          {results.length === 0 ? (
            <EmptyLine text="No students took part in this session." />
          ) : (
            <View style={{ gap: 8 }}>
              {results.map((r) => {
                const open = expanded === r.studentId;
                return (
                  <View key={r.studentId} style={{ gap: 10 }}>
                    <Pressable
                      onPress={() => onToggle(r.studentId)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      style={({ pressed }) => ({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: open ? "#B69AFF66" : C.border,
                        backgroundColor: open ? "#1D1A24" : C.surface,
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <Text style={{ color: C.muted, fontWeight: "900", width: 28 }}>#{r.rank}</Text>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
                          {r.name}
                        </Text>
                        <Text style={{ color: C.faint, fontSize: 12 }}>
                          <Text style={{ color: C.success }}>{r.correct} correct</Text> ·{" "}
                          <Text style={{ color: C.danger }}>{r.incorrect} incorrect</Text> · {r.unanswered}{" "}
                          unanswered
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={{ color: C.text, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
                          {r.score}/{session.totalQuestions}
                        </Text>
                        <Text style={{ color: C.faint, fontSize: 11 }}>
                          {fmtPct(r.percent)}
                          {r.timeTaken !== null ? ` · ${formatTimeTaken(r.timeTaken)}` : ""}
                        </Text>
                      </View>
                      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={C.faint} />
                    </Pressable>
                    {open ? (
                      <AnswerReview items={A.studentReview(ds, session.id, r.studentId)} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </Panel>
      </View>
    </>
  );
}

function ExportButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={Platform.OS === "web" ? "Download CSV" : "Share CSV"}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: "#3A2F55",
        backgroundColor: "#1D1A24",
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      <Ionicons name="download-outline" size={15} color={C.primary} />
      <Text style={{ color: C.text, fontWeight: "700", fontSize: 13 }}>
        {Platform.OS === "web" ? "Export CSV" : "Share CSV"}
      </Text>
    </Pressable>
  );
}

function Chip({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: "#2A203B",
      }}
    >
      <Ionicons name={icon} size={13} color={C.primary} />
      <Text style={{ color: "#E4D9FF", fontSize: 12, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}
