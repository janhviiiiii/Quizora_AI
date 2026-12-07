// Live quiz session operations. All state changes go through server RPCs
// that validate role, ownership, session state and deadlines.
import { supabase } from "@/lib/supabase";

import type {
  ActiveParticipation,
  AssessmentQuestion,
  ClassroomLiveSession,
  LiveAssessment,
  LiveLeaderboardEntry,
  LiveSessionState,
  SubmitResult,
  MyLiveResult,
  SessionParticipant,
  SessionResults,
  SessionSummary,
} from "@/types/session.types";

type DbError = { code?: string; message?: string } | null;

function toError(error: DbError, fallback: string): Error {
  if (
    error?.code === "PGRST202" ||
    error?.code === "PGRST205" ||
    error?.code === "42P01"
  ) {
    return new Error(
      "Live session database is not set up yet. Please run the Supabase migrations.",
    );
  }
  return new Error(error?.message || fallback);
}

const ROOM_CODE_PATTERN = /^\d{6}$/;

export function normalizeRoomCode(code: string) {
  return code.replace(/\D/g, "");
}

export function validateRoomCode(code: string): string | null {
  const normalized = normalizeRoomCode(code);
  if (!normalized) return "Please enter a room code.";
  if (!ROOM_CODE_PATTERN.test(normalized)) return "Room codes have 6 digits.";
  return null;
}

// Overall assessment duration (must match the database check).
export const DURATION_LIMITS = { min: 30, max: 4 * 60 * 60 };

export function defaultDurationSeconds(questionCount: number, timePerQuestion: number) {
  return Math.min(
    DURATION_LIMITS.max,
    Math.max(DURATION_LIMITS.min, questionCount * timePerQuestion),
  );
}

export function validateDuration(seconds: number): string | null {
  if (!Number.isInteger(seconds) || seconds < DURATION_LIMITS.min) {
    return "Duration must be at least 30 seconds.";
  }
  if (seconds > DURATION_LIMITS.max) return "Duration cannot exceed 4 hours.";
  return null;
}

// Compact time taken for leaderboards: 72 -> "1m 12s", 45 -> "45s".
export function formatTimeTaken(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

// 90 -> "1 min 30 s", 3600 -> "60 min"
export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

type SessionRow = {
  id: string;
  quiz_title: string;
  mode: SessionSummary["mode"];
  room_code: string;
  status: SessionSummary["status"];
  total_questions: number;
  created_at: string;
  ended_at: string | null;
  classrooms: { name: string } | null;
  session_participants: { score: number }[] | null;
};

function toSummary(row: SessionRow): SessionSummary {
  const scores = (row.session_participants ?? []).map((p) => p.score);
  return {
    id: row.id,
    quiz_title: row.quiz_title,
    mode: row.mode,
    room_code: row.room_code,
    status: row.status,
    total_questions: row.total_questions,
    created_at: row.created_at,
    ended_at: row.ended_at,
    classroom_name: row.classrooms?.name ?? null,
    participant_count: scores.length,
    average_score:
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100
        : null,
  };
}

export const sessionService = {
  // ---------- Teacher ----------

  async createSession(
    quizId: string,
    classroomId: string | null,
    durationSeconds: number,
  ): Promise<string> {
    const { data, error } = await supabase.rpc("create_live_session", {
      p_quiz_id: quizId,
      p_classroom_id: classroomId,
      p_duration_seconds: durationSeconds,
    });
    if (error) throw toError(error, "Unable to create the live session.");
    return data as string;
  },

  // Exact counts of the teacher's sessions by state (RLS: own sessions only).
  async countSessions(): Promise<{ live: number; completed: number }> {
    const count = async (statuses: SessionSummary["status"][]) => {
      const { count: n, error } = await supabase
        .from("quiz_sessions")
        .select("id", { count: "exact", head: true })
        .in("status", statuses);
      if (error) throw toError(error, "Unable to load live sessions.");
      return n ?? 0;
    };
    const [live, completed] = await Promise.all([count(["waiting", "active"]), count(["completed"])]);
    return { live, completed };
  },

  // Teacher's sessions (RLS: own sessions only), newest first.
  async listSessions(
    limit = 50,
    statuses?: SessionSummary["status"][],
  ): Promise<SessionSummary[]> {
    let query = supabase
      .from("quiz_sessions")
      .select(
        "id, quiz_title, mode, room_code, status, total_questions, created_at, ended_at, classrooms(name), session_participants(score)",
      );
    if (statuses?.length) query = query.in("status", statuses);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);

    if (error) throw toError(error, "Unable to load live sessions.");
    return ((data ?? []) as unknown as SessionRow[]).map(toSummary);
  },

  async listParticipants(sessionId: string): Promise<SessionParticipant[]> {
    const { data, error } = await supabase
      .from("session_participants")
      .select("student_id, display_name, joined_at")
      .eq("session_id", sessionId)
      .order("joined_at", { ascending: true });

    if (error) throw toError(error, "Unable to load participants.");
    return (data ?? []) as SessionParticipant[];
  },

  async startSession(sessionId: string): Promise<void> {
    const { error } = await supabase.rpc("start_live_session", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to start the quiz.");
  },

  // Cancels a waiting session, or finalizes every participant of an active one.
  async endSession(sessionId: string): Promise<string> {
    const { data, error } = await supabase.rpc("end_live_session", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to end the session.");
    return data as string;
  },

  // ---------- Shared ----------

  async getState(sessionId: string): Promise<LiveSessionState> {
    const { data, error } = await supabase.rpc("get_live_session_state", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to load the live session.");
    return data as LiveSessionState;
  },

  async getResults(sessionId: string): Promise<SessionResults> {
    const { data, error } = await supabase.rpc("get_session_results", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to load results.");
    return data as SessionResults;
  },

  // ---------- Student ----------

  async joinSession(roomCode: string): Promise<string> {
    const { data, error } = await supabase.rpc("join_live_session", {
      p_room_code: normalizeRoomCode(roomCode),
    });
    if (error) throw toError(error, "Unable to join the quiz.");
    return data as string;
  },

  // Student's questions in their randomized order plus saved answers.
  async getAssessment(sessionId: string): Promise<LiveAssessment> {
    const { data, error } = await supabase.rpc("get_live_assessment", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to load the questions.");
    const raw = data as {
      questions: AssessmentQuestion[];
      answers: { position: number; selected_option: number }[];
      submitted: boolean;
    };
    const answers: Record<number, number> = {};
    for (const a of raw.answers ?? []) answers[a.position] = a.selected_option;
    return { questions: raw.questions ?? [], answers, submitted: raw.submitted };
  },

  // Saves (or clears with null) one answer. Returns the answered count.
  async saveAnswer(
    sessionId: string,
    position: number,
    selected: number | null,
  ): Promise<number> {
    const { data, error } = await supabase.rpc("save_live_answer", {
      p_session_id: sessionId,
      p_position: position,
      p_selected: selected,
    });
    if (error) throw toError(error, "Unable to save your answer.");
    return data as number;
  },

  // Final submission (idempotent): locks answers and scores on the server.
  async submitAssessment(sessionId: string): Promise<SubmitResult> {
    const { data, error } = await supabase.rpc("submit_live_assessment", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to submit the quiz.");
    return data as SubmitResult;
  },

  // ---------- Shared (leaderboard) ----------

  async getLeaderboard(sessionId: string): Promise<LiveLeaderboardEntry[]> {
    const { data, error } = await supabase.rpc("get_live_leaderboard", {
      p_session_id: sessionId,
    });
    if (error) throw toError(error, "Unable to load the leaderboard.");
    return (data ?? []) as LiveLeaderboardEntry[];
  },

  // Waiting/active sessions the student has joined (RLS: own participations).
  async listMyActiveSessions(): Promise<ActiveParticipation[]> {
    const { data, error } = await supabase
      .from("quiz_sessions")
      .select("id, quiz_title, status")
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false });

    if (error) throw toError(error, "Unable to load your live quizzes.");
    return (data ?? []) as ActiveParticipation[];
  },

  // Live quizzes in my classrooms that I have not joined yet ([] if the
  // backend function is not deployed yet).
  async listMyClassroomLiveSessions(): Promise<ClassroomLiveSession[]> {
    const { data, error } = await supabase.rpc("get_my_classroom_live_sessions");
    if (error) {
      if (error.code === "PGRST202") return [];
      throw toError(error, "Unable to load live quizzes.");
    }
    return (data ?? []) as ClassroomLiveSession[];
  },

  // Own completed quizzes with topic, classroom and time taken.
  // Falls back to the basic list if the newer function is not deployed yet.
  async getMyResults(): Promise<MyLiveResult[]> {
    const detailed = await supabase.rpc("get_my_result_history");
    if (!detailed.error) return (detailed.data ?? []) as MyLiveResult[];
    if (detailed.error.code !== "PGRST202") {
      throw toError(detailed.error, "Unable to load your results.");
    }
    const { data, error } = await supabase.rpc("get_my_live_results");
    if (error) throw toError(error, "Unable to load your results.");
    return (data ?? []) as MyLiveResult[];
  },
};
