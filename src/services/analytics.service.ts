// Teacher performance analytics.
//
// loadDataset() reads the teacher's own completed sessions (RLS restricts
// every query to sessions the teacher owns) once; the pure compute helpers
// below then derive every view/filter on the client, so switching filters is
// instant and needs no extra requests or database objects.
//
// Calculation rules:
// - Attempt % = score / that session's question count (normalizes quizzes of
//   different lengths). Averages are the mean of attempt percentages.
// - Quizzes are grouped by quiz id; sessions by session id; students by user id.
// - Questions come from each session's immutable snapshot. The same question
//   is merged across sessions only when text, options and correct answer are
//   identical, so edited quiz versions are never combined.
// - Question accuracy uses every finalized attempt that received the question:
//   correct + incorrect + unanswered = attempts (unanswered scores zero but is
//   reported separately).
import { supabase } from "@/lib/supabase";

import type {
  AnalyticsAnswer,
  AnalyticsAttempt,
  AnalyticsDataset,
  AnalyticsFilters,
  AnalyticsQuestion,
  AnalyticsSession,
  QuestionStat,
  QuizMeta,
  QuizPerformance,
  ScopeSummary,
  ScoreBucket,
  SessionStudentResult,
  StudentStat,
} from "@/types/analytics.types";

const SESSION_LIMIT = 100;
const PAGE = 1000; // PostgREST default max rows per response
const MAX_ROWS = 50000;
// Students below this average (within the current scope) need attention.
export const ATTENTION_THRESHOLD = 50;

type DbError = { code?: string; message?: string } | null;

function toError(error: DbError, fallback: string) {
  if (error?.code === "PGRST205" || error?.code === "42P01") {
    return new Error("Live session database is not set up yet. Please run the Supabase migrations.");
  }
  return new Error(error?.message || fallback);
}

async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: DbError }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw toError(error, "Unable to load analytics.");
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  return rows;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// Mirrors public.live_time_taken_seconds(): whole seconds from session start
// to submission, capped at the session deadline. Null when unknown.
function timeTakenSeconds(submitted: string | null, started: string | null, endsAt: string | null) {
  if (!submitted || !started) return null;
  const end = Math.min(Date.parse(submitted), endsAt ? Date.parse(endsAt) : Infinity);
  return Math.max(0, Math.floor((end - Date.parse(started)) / 1000));
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

type SessionRow = {
  id: string;
  quiz_id: string | null;
  quiz_title: string;
  classroom_id: string | null;
  total_questions: number;
  duration_seconds: number | null;
  started_at: string | null;
  ends_at: string | null;
  ended_at: string | null;
  classrooms: { name: string } | null;
  quizzes: { title: string; topic: string | null; difficulty: string | null } | null;
};

async function loadDataset(): Promise<AnalyticsDataset> {
  const { data, error } = await supabase
    .from("quiz_sessions")
    .select(
      "id, quiz_id, quiz_title, classroom_id, total_questions, duration_seconds, started_at, ends_at, ended_at, classrooms(name), quizzes(title, topic, difficulty)",
    )
    .eq("status", "completed")
    .order("ended_at", { ascending: false })
    .limit(SESSION_LIMIT + 1);
  if (error) throw toError(error, "Unable to load analytics.");

  const rows = (data ?? []) as unknown as SessionRow[];
  const truncated = rows.length > SESSION_LIMIT;
  const sessionRows = rows.slice(0, SESSION_LIMIT);

  const quizMap = new Map<string, QuizMeta>();
  const classroomMap = new Map<string, string>();
  let hasOpenSessions = false;

  const sessions: AnalyticsSession[] = sessionRows.map((r) => {
    const quizKey = r.quiz_id ?? `deleted:${r.quiz_title}`;
    if (!quizMap.has(quizKey)) {
      quizMap.set(quizKey, {
        key: quizKey,
        // Current title when the quiz still exists, otherwise the snapshot title.
        title: r.quizzes?.title ?? `${r.quiz_title} (deleted quiz)`,
        topic: r.quizzes?.topic ?? null,
        difficulty: r.quizzes?.difficulty ?? null,
      });
    }
    if (r.classroom_id) classroomMap.set(r.classroom_id, r.classrooms?.name ?? "Classroom");
    else hasOpenSessions = true;
    return {
      id: r.id,
      quizKey,
      quizTitle: r.quiz_title,
      classroomId: r.classroom_id,
      classroomName: r.classroom_id ? (r.classrooms?.name ?? "Classroom") : null,
      totalQuestions: r.total_questions,
      durationSeconds: r.duration_seconds,
      startedAt: r.started_at,
      endedAt: r.ended_at,
    };
  });

  const ids = sessions.map((s) => s.id);
  const totalById = new Map(sessions.map((s) => [s.id, s.totalQuestions]));
  const timingById = new Map(sessionRows.map((r) => [r.id, { start: r.started_at, end: r.ends_at }]));

  type P = {
    session_id: string;
    student_id: string;
    display_name: string;
    score: number;
    correct_count: number;
    answered_count: number;
    submitted_at: string | null;
  };
  type Q = {
    session_id: string;
    position: number;
    question_text: string;
    options: string[];
    correct_answer: number;
    explanation: string;
  };
  type A = {
    session_id: string;
    student_id: string;
    question_position: number;
    selected_option: number;
    is_correct: boolean | null;
  };

  // Chunk the id list so request URLs stay short.
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 25) chunks.push(ids.slice(i, i + 25));

  const results = await Promise.all(
    chunks.map((chunk) =>
      Promise.all([
        fetchAll<P>((from, to) =>
          supabase
            .from("session_participants")
            .select("session_id, student_id, display_name, score, correct_count, answered_count, submitted_at")
            .in("session_id", chunk)
            .order("session_id")
            .order("student_id")
            .range(from, to),
        ),
        fetchAll<Q>((from, to) =>
          supabase
            .from("session_questions")
            .select("session_id, position, question_text, options, correct_answer, explanation")
            .in("session_id", chunk)
            .order("session_id")
            .order("position")
            .range(from, to),
        ),
        fetchAll<A>((from, to) =>
          supabase
            .from("session_answers")
            .select("session_id, student_id, question_position, selected_option, is_correct")
            .in("session_id", chunk)
            .order("session_id")
            .order("student_id")
            .order("question_position")
            .range(from, to),
        ),
      ]),
    ),
  );

  const attempts: AnalyticsAttempt[] = [];
  const questions: AnalyticsQuestion[] = [];
  const answers: AnalyticsAnswer[] = [];
  for (const [ps, qs, as] of results) {
    for (const p of ps) {
      const total = totalById.get(p.session_id) ?? 0;
      const timing = timingById.get(p.session_id);
      attempts.push({
        timeTaken: timeTakenSeconds(p.submitted_at, timing?.start ?? null, timing?.end ?? null),
        sessionId: p.session_id,
        studentId: p.student_id,
        name: p.display_name,
        score: p.score,
        correct: p.correct_count,
        answered: p.answered_count,
        percent: total > 0 ? (p.score / total) * 100 : 0,
      });
    }
    for (const q of qs) {
      questions.push({
        sessionId: q.session_id,
        position: q.position,
        text: q.question_text,
        options: q.options,
        correctAnswer: q.correct_answer,
        explanation: q.explanation,
      });
    }
    for (const a of as) {
      answers.push({
        sessionId: a.session_id,
        studentId: a.student_id,
        position: a.question_position,
        selected: a.selected_option,
        isCorrect: a.is_correct,
      });
    }
  }

  return {
    sessions,
    attempts,
    questions,
    answers,
    quizzes: [...quizMap.values()].sort((a, b) => a.title.localeCompare(b.title)),
    classrooms: [...classroomMap.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    hasOpenSessions,
    truncated,
  };
}

// ---------------------------------------------------------------------------
// Scoping
// ---------------------------------------------------------------------------

function matchesClassroom(s: AnalyticsSession, classroom: AnalyticsFilters["classroom"]) {
  if (classroom === "all") return true;
  if (classroom === "open") return s.classroomId === null;
  return s.classroomId === classroom;
}

// Sessions in scope for the given filters (newest first).
function scopeSessions(
  ds: AnalyticsDataset,
  f: { classroom: AnalyticsFilters["classroom"]; quiz?: string | null; session?: string | null },
) {
  return ds.sessions.filter(
    (s) =>
      matchesClassroom(s, f.classroom) &&
      (!f.quiz || s.quizKey === f.quiz) &&
      (!f.session || s.id === f.session),
  );
}

function attemptsFor(ds: AnalyticsDataset, sessionIds: Set<string>) {
  return ds.attempts.filter((a) => sessionIds.has(a.sessionId));
}

// ---------------------------------------------------------------------------
// Computations
// ---------------------------------------------------------------------------

function summarize(sessions: AnalyticsSession[], attempts: AnalyticsAttempt[]): ScopeSummary {
  const pcts = attempts.map((a) => a.percent);
  const avg = mean(pcts);
  return {
    sessions: sessions.length,
    attempts: attempts.length,
    uniqueStudents: new Set(attempts.map((a) => a.studentId)).size,
    averagePercent: avg === null ? null : round1(avg),
    highestPercent: pcts.length ? round1(Math.max(...pcts)) : null,
    lowestPercent: pcts.length ? round1(Math.min(...pcts)) : null,
  };
}

const BUCKETS = ["0–19%", "20–39%", "40–59%", "60–79%", "80–100%"];

function distribution(attempts: AnalyticsAttempt[]): ScoreBucket[] {
  const out = BUCKETS.map((label) => ({ label, count: 0 }));
  for (const a of attempts) out[Math.min(4, Math.floor(a.percent / 20))].count += 1;
  return out;
}

function quizPerformance(ds: AnalyticsDataset, sessions: AnalyticsSession[]): QuizPerformance[] {
  const byQuiz = new Map<string, AnalyticsSession[]>();
  for (const s of sessions) byQuiz.set(s.quizKey, [...(byQuiz.get(s.quizKey) ?? []), s]);
  const titles = new Map(ds.quizzes.map((q) => [q.key, q.title]));
  return [...byQuiz.entries()]
    .map(([key, list]) => {
      const att = attemptsFor(ds, new Set(list.map((s) => s.id)));
      const avg = mean(att.map((a) => a.percent));
      return {
        key,
        title: titles.get(key) ?? list[0].quizTitle,
        sessions: list.length,
        attempts: att.length,
        averagePercent: avg === null ? null : round1(avg),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

function studentStats(attempts: AnalyticsAttempt[]): StudentStat[] {
  const map = new Map<string, { name: string; pcts: number[] }>();
  for (const a of attempts) {
    const entry = map.get(a.studentId) ?? { name: a.name, pcts: [] };
    entry.pcts.push(a.percent);
    map.set(a.studentId, entry);
  }
  return [...map.entries()].map(([studentId, s]) => ({
    studentId,
    name: s.name,
    attempts: s.pcts.length,
    averagePercent: round1(mean(s.pcts) ?? 0),
    highestPercent: round1(Math.max(...s.pcts)),
  }));
}

function topAndAttention(attempts: AnalyticsAttempt[], limit = 5) {
  const stats = studentStats(attempts); // only students with completed attempts
  return {
    top: [...stats]
      .sort((a, b) => b.averagePercent - a.averagePercent || b.attempts - a.attempts)
      .slice(0, limit),
    attention: stats
      .filter((s) => s.averagePercent < ATTENTION_THRESHOLD)
      .sort((a, b) => a.averagePercent - b.averagePercent)
      .slice(0, limit),
  };
}

// Question-wise stats for the given sessions (all questions, lowest correct first).
function questionStats(ds: AnalyticsDataset, sessions: AnalyticsSession[]): QuestionStat[] {
  const ids = new Set(sessions.map((s) => s.id));
  const participantsBySession = new Map<string, number>();
  for (const a of ds.attempts) {
    if (ids.has(a.sessionId)) {
      participantsBySession.set(a.sessionId, (participantsBySession.get(a.sessionId) ?? 0) + 1);
    }
  }
  const answerTally = new Map<string, { correct: number; incorrect: number }>();
  for (const a of ds.answers) {
    if (!ids.has(a.sessionId)) continue;
    const k = `${a.sessionId}:${a.position}`;
    const t = answerTally.get(k) ?? { correct: 0, incorrect: 0 };
    if (a.isCorrect === true) t.correct += 1;
    else if (a.isCorrect === false) t.incorrect += 1;
    answerTally.set(k, t);
  }

  const merged = new Map<string, QuestionStat>();
  for (const q of ds.questions) {
    if (!ids.has(q.sessionId)) continue;
    const attempts = participantsBySession.get(q.sessionId) ?? 0;
    if (attempts === 0) continue;
    // Same version only: identical text, options and correct answer.
    const key = JSON.stringify([q.text, q.options, q.correctAnswer]);
    const t = answerTally.get(`${q.sessionId}:${q.position}`) ?? { correct: 0, incorrect: 0 };
    const entry =
      merged.get(key) ??
      ({
        key,
        text: q.text,
        options: q.options,
        correctAnswer: q.correctAnswer,
        attempts: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
        correctRate: 0,
        sessions: 0,
      } as QuestionStat);
    entry.attempts += attempts;
    entry.correct += t.correct;
    entry.incorrect += t.incorrect;
    entry.unanswered += Math.max(0, attempts - t.correct - t.incorrect);
    entry.sessions += 1;
    merged.set(key, entry);
  }
  return [...merged.values()]
    .map((q) => ({ ...q, correctRate: round1((q.correct / q.attempts) * 100) }))
    .sort((a, b) => a.correctRate - b.correctRate || b.attempts - a.attempts);
}

function sessionStudentResults(ds: AnalyticsDataset, session: AnalyticsSession): SessionStudentResult[] {
  // Same rule as the leaderboard/results RPCs: score desc, then time taken asc
  // (unknown time sorts last); identical score and time share a rank.
  const t = (x: AnalyticsAttempt) => x.timeTaken ?? Number.MAX_SAFE_INTEGER;
  const list = ds.attempts
    .filter((a) => a.sessionId === session.id)
    .sort((a, b) => b.score - a.score || t(a) - t(b) || a.name.localeCompare(b.name));
  return list.map((a) => ({
    studentId: a.studentId,
    name: a.name,
    timeTaken: a.timeTaken,
    rank: 1 + list.filter((o) => o.score > a.score || (o.score === a.score && t(o) < t(a))).length,
    score: a.score,
    percent: round1(a.percent),
    correct: a.correct,
    incorrect: Math.max(0, a.answered - a.correct),
    unanswered: Math.max(0, session.totalQuestions - a.answered),
  }));
}

// One student's answers in a session (question order = session position).
function studentReview(ds: AnalyticsDataset, sessionId: string, studentId: string) {
  const mine = new Map(
    ds.answers
      .filter((a) => a.sessionId === sessionId && a.studentId === studentId)
      .map((a) => [a.position, a]),
  );
  return ds.questions
    .filter((q) => q.sessionId === sessionId)
    .sort((a, b) => a.position - b.position)
    .map((q, i) => ({
      number: i + 1,
      question_text: q.text,
      options: q.options,
      correct_answer: q.correctAnswer,
      explanation: q.explanation,
      selected_option: mine.get(q.position)?.selected ?? null,
    }));
}

// ---------------------------------------------------------------------------
// CSV exports (same numbers as the screens)
// ---------------------------------------------------------------------------

const isoDate = (v: string | null) => (v ? new Date(v).toISOString().replace("T", " ").slice(0, 16) : "");

function sessionCsv(ds: AnalyticsDataset, session: AnalyticsSession) {
  const header = [
    "Rank",
    "Student",
    "Score",
    "Total questions",
    "Percentage",
    "Time taken (s)",
    "Correct",
    "Incorrect",
    "Unanswered",
  ];
  const rows = sessionStudentResults(ds, session).map((r) => [
    r.rank,
    r.name,
    r.score,
    session.totalQuestions,
    r.percent,
    r.timeTaken,
    r.correct,
    r.incorrect,
    r.unanswered,
  ]);
  return { header, rows };
}

// One row per attempt across the given sessions (e.g. all sessions of a quiz).
function attemptsCsv(ds: AnalyticsDataset, sessions: AnalyticsSession[]) {
  const header = [
    "Quiz",
    "Session date",
    "Classroom",
    "Rank",
    "Student",
    "Score",
    "Total questions",
    "Percentage",
    "Time taken (s)",
    "Correct",
    "Incorrect",
    "Unanswered",
  ];
  const rows = sessions.flatMap((s) =>
    sessionStudentResults(ds, s).map((r) => [
      s.quizTitle,
      isoDate(s.endedAt),
      s.classroomName ?? "Open session",
      r.rank,
      r.name,
      r.score,
      s.totalQuestions,
      r.percent,
      r.timeTaken,
      r.correct,
      r.incorrect,
      r.unanswered,
    ]),
  );
  return { header, rows };
}

export const analyticsService = {
  sessionCsv,
  attemptsCsv,
  loadDataset,
  scopeSessions,
  attemptsFor,
  summarize,
  distribution,
  quizPerformance,
  topAndAttention,
  questionStats,
  sessionStudentResults,
  studentReview,
};
