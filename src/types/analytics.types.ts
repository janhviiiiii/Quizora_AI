// Teacher performance analytics, computed from completed live sessions.

export type AnalyticsView = "overview" | "quiz" | "session";

// "all", "open" (sessions without a classroom) or a classroom id.
export type ClassroomFilter = "all" | "open" | string;

export type AnalyticsFilters = {
  classroom: ClassroomFilter;
  quiz: string | null; // quiz key (see AnalyticsSession.quizKey); null = all
  session: string | null; // session id; null = none selected
};

// ---------- Raw (fetched once) ----------

export type AnalyticsSession = {
  id: string;
  // Stable grouping key: the quiz id, or "deleted:<title>" when the source
  // quiz no longer exists (quiz_id was set to null).
  quizKey: string;
  quizTitle: string;
  classroomId: string | null;
  classroomName: string | null;
  totalQuestions: number;
  durationSeconds: number | null;
  startedAt: string | null;
  endedAt: string | null;
};

export type AnalyticsAttempt = {
  sessionId: string;
  studentId: string;
  name: string;
  score: number;
  correct: number;
  answered: number;
  percent: number; // score normalized by the session's question count
  timeTaken: number | null; // seconds, capped at the deadline (ranking tie-break)
};

export type AnalyticsQuestion = {
  sessionId: string;
  position: number;
  text: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
};

export type AnalyticsAnswer = {
  sessionId: string;
  studentId: string;
  position: number;
  selected: number;
  isCorrect: boolean | null;
};

export type QuizMeta = { key: string; title: string; topic: string | null; difficulty: string | null };

export type AnalyticsDataset = {
  sessions: AnalyticsSession[]; // newest first
  attempts: AnalyticsAttempt[];
  questions: AnalyticsQuestion[];
  answers: AnalyticsAnswer[];
  quizzes: QuizMeta[]; // only quizzes that have completed sessions
  classrooms: { id: string; name: string }[];
  hasOpenSessions: boolean;
  truncated: boolean; // more completed sessions exist than were loaded
};

// ---------- Computed ----------

export type ScopeSummary = {
  sessions: number;
  attempts: number;
  uniqueStudents: number;
  averagePercent: number | null;
  highestPercent: number | null;
  lowestPercent: number | null;
};

export type ScoreBucket = { label: string; count: number };

export type QuizPerformance = {
  key: string;
  title: string;
  sessions: number;
  attempts: number;
  averagePercent: number | null;
};

export type QuestionStat = {
  key: string;
  text: string;
  options: string[];
  correctAnswer: number;
  attempts: number; // finalized attempts that received this question
  correct: number;
  incorrect: number;
  unanswered: number;
  correctRate: number; // 0..100
  // > 1 when the same question version appeared in several sessions
  sessions: number;
};

export type StudentStat = {
  studentId: string;
  name: string;
  attempts: number;
  averagePercent: number;
  highestPercent: number;
};

export type SessionStudentResult = {
  studentId: string;
  name: string;
  rank: number;
  score: number;
  percent: number;
  timeTaken: number | null;
  correct: number;
  incorrect: number;
  unanswered: number;
};
