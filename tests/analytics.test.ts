import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { analyticsService as A } from "@/services/analytics.service";
import type { AnalyticsDataset, AnalyticsSession } from "@/types/analytics.types";

const session = (id: string, extra: Partial<AnalyticsSession> = {}): AnalyticsSession => ({
  id,
  quizKey: "quiz-1",
  quizTitle: "Biology",
  classroomId: null,
  classroomName: null,
  totalQuestions: 2,
  durationSeconds: 120,
  startedAt: "2026-12-01T10:00:00Z",
  endedAt: "2026-12-01T10:02:00Z",
  ...extra,
});

const attempt = (sessionId: string, studentId: string, score: number, total: number, timeTaken: number | null) => ({
  sessionId,
  studentId,
  name: studentId,
  score,
  correct: score,
  answered: total,
  percent: (score / total) * 100,
  timeTaken,
});

const Q1 = { text: "Root?", options: ["A", "B", "C", "D"], correctAnswer: 3, explanation: "" };
const Q2 = { text: "Leaf?", options: ["A", "B", "C", "D"], correctAnswer: 0, explanation: "" };

// Session s1 (open): Asha 2/2 in 40s, Ravi 1/2 in 30s, Meena 1/2 in 30s.
// Session s2 (classroom c1): Asha 0/2.
const ds: AnalyticsDataset = {
  sessions: [session("s2", { classroomId: "c1", classroomName: "10-A" }), session("s1")],
  attempts: [
    attempt("s1", "Asha", 2, 2, 40),
    attempt("s1", "Ravi", 1, 2, 30),
    attempt("s1", "Meena", 1, 2, 30),
    attempt("s2", "Asha", 0, 2, 60),
  ],
  questions: [
    { sessionId: "s1", position: 0, ...Q1 },
    { sessionId: "s1", position: 1, ...Q2 },
    { sessionId: "s2", position: 0, ...Q1 },
    { sessionId: "s2", position: 1, ...Q2 },
  ],
  answers: [
    { sessionId: "s1", studentId: "Asha", position: 0, selected: 3, isCorrect: true },
    { sessionId: "s1", studentId: "Asha", position: 1, selected: 0, isCorrect: true },
    { sessionId: "s1", studentId: "Ravi", position: 0, selected: 1, isCorrect: false },
    { sessionId: "s1", studentId: "Ravi", position: 1, selected: 0, isCorrect: true },
    { sessionId: "s1", studentId: "Meena", position: 1, selected: 0, isCorrect: true },
    // Meena skipped Q1; Asha skipped everything in s2.
  ],
  quizzes: [{ key: "quiz-1", title: "Biology", topic: "Plants", difficulty: "easy" }],
  classrooms: [{ id: "c1", name: "10-A" }],
  hasOpenSessions: true,
  truncated: false,
};

describe("scoping", () => {
  test("filters sessions by classroom, open sessions or all", () => {
    assert.deepEqual(A.scopeSessions(ds, { classroom: "all" }).map((s) => s.id), ["s2", "s1"]);
    assert.deepEqual(A.scopeSessions(ds, { classroom: "open" }).map((s) => s.id), ["s1"]);
    assert.deepEqual(A.scopeSessions(ds, { classroom: "c1" }).map((s) => s.id), ["s2"]);
  });
});

describe("summary figures", () => {
  test("averages, highest, lowest and unique students", () => {
    const sum = A.summarize(ds.sessions, ds.attempts);
    assert.deepEqual(sum, {
      sessions: 2,
      attempts: 4,
      uniqueStudents: 3,
      averagePercent: 50, // (100 + 50 + 50 + 0) / 4
      highestPercent: 100,
      lowestPercent: 0,
    });
  });

  test("score distribution puts 100% in the top bucket", () => {
    assert.deepEqual(A.distribution(ds.attempts).map((b) => b.count), [1, 0, 2, 0, 1]);
  });

  test("students under 50% average are flagged for attention", () => {
    const { top, attention } = A.topAndAttention(ds.attempts);
    // All three average 50%; ties go to more attempts (Asha: 2), then keep order.
    assert.deepEqual(top.map((s) => s.name), ["Asha", "Ravi", "Meena"]);
    assert.deepEqual(attention, []); // Asha averages 50%, which is not below 50
    const s2Only = A.topAndAttention(A.attemptsFor(ds, new Set(["s2"])));
    assert.deepEqual(s2Only.attention.map((s) => s.name), ["Asha"]);
  });
});

describe("question stats", () => {
  test("merges identical questions across sessions and counts unanswered", () => {
    const stats = A.questionStats(ds, ds.sessions);
    const root = stats.find((q) => q.text === "Root?");
    const leaf = stats.find((q) => q.text === "Leaf?");
    // Root?: 4 attempts → 1 correct, 1 incorrect, 2 unanswered.
    assert.deepEqual(
      [root?.attempts, root?.correct, root?.incorrect, root?.unanswered, root?.sessions, root?.correctRate],
      [4, 1, 1, 2, 2, 25],
    );
    assert.equal(leaf?.correctRate, 75);
    assert.equal(stats[0].text, "Root?", "lowest correct rate comes first");
  });

  test("an edited question is not merged with the old version", () => {
    const edited: AnalyticsDataset = {
      ...ds,
      questions: ds.questions.map((q) => (q.sessionId === "s2" && q.position === 0 ? { ...q, correctAnswer: 2 } : q)),
    };
    assert.equal(A.questionStats(edited, edited.sessions).filter((q) => q.text === "Root?").length, 2);
  });
});

describe("session results", () => {
  test("ranks by score, then time; equal score and time share a rank", () => {
    const rows = A.sessionStudentResults(ds, ds.sessions[1]);
    assert.deepEqual(
      rows.map((r) => [r.name, r.rank, r.correct, r.incorrect, r.unanswered]),
      [
        ["Asha", 1, 2, 0, 0],
        ["Meena", 2, 1, 1, 0],
        ["Ravi", 2, 1, 1, 0],
      ],
    );
  });

  test("session CSV has one row per student in rank order", () => {
    const { header, rows } = A.sessionCsv(ds, ds.sessions[1]);
    assert.equal(header[0], "Rank");
    assert.deepEqual(rows.map((r) => r[1]), ["Asha", "Meena", "Ravi"]);
  });

  test("a student's review shows their chosen option or null when skipped", () => {
    const review = A.studentReview(ds, "s1", "Meena");
    assert.deepEqual(review.map((q) => q.selected_option), [null, 0]);
  });
});
