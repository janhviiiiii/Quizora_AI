// Live session interfaces (match public.quiz_sessions and session RPCs)
export type SessionStatus = "waiting" | "active" | "completed" | "cancelled";
export type SessionMode = "open" | "classroom";

// get_live_session_state(): "my_*" fields are present for students only.
export interface LiveSessionState {
  id: string;
  quiz_title: string;
  teacher_name: string | null;
  mode: SessionMode;
  classroom_name: string | null;
  room_code: string;
  status: SessionStatus;
  total_questions: number;
  time_per_question: number;
  duration_seconds: number;
  started_at: string | null;
  ends_at: string | null;
  server_now: string;
  participant_count: number;
  submitted_count: number;
  is_owner: boolean;
  // Student only
  my_submitted?: boolean;
  my_answered_count?: number;
  my_score?: number | null;
}

// One question in the student's own randomized order (no answer key).
export interface AssessmentQuestion {
  position: number; // immutable session question id
  number: number; // 1-based display number for this student
  question_text: string;
  options: string[];
}

export interface LiveAssessment {
  questions: AssessmentQuestion[];
  answers: Record<number, number>; // position -> selected option
  submitted: boolean;
}

// Live leaderboard row: score/rank only after the participant is finalized.
// One leaderboard row pushed over the live WebSocket channel.
export interface LiveParticipantUpdate {
  key: string;
  display_name: string;
  answered_count: number;
  submitted: boolean;
  score: number | null;
  time_taken_seconds: number | null;
}

export interface LiveLeaderboardEntry {
  // Opaque per-session row id; matches LiveParticipantUpdate.key.
  key?: string;
  rank: number | null;
  display_name: string;
  score: number | null;
  answered_count: number;
  submitted: boolean;
  // Seconds from start to submission (capped at the deadline); ties on score
  // are ranked by this. Null until submitted.
  time_taken_seconds?: number | null;
  is_me: boolean;
}

export interface SubmitResult {
  score: number;
  answered_count: number;
  total_questions: number;
  submitted_at: string | null;
}

// Student answer review (only after the session has ended).
export interface ReviewItem {
  number: number;
  question_text: string;
  options: string[];
  correct_answer: number;
  explanation: string;
  selected_option: number | null;
}

// Teacher session list row.
export interface SessionSummary {
  id: string;
  quiz_title: string;
  mode: SessionMode;
  room_code: string;
  status: SessionStatus;
  total_questions: number;
  created_at: string;
  ended_at: string | null;
  classroom_name: string | null;
  participant_count: number;
  average_score: number | null;
}

export interface SessionParticipant {
  student_id: string;
  display_name: string;
  joined_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  score: number;
  time_taken_seconds?: number | null;
  is_me: boolean;
  // Teacher only
  correct_count?: number;
  incorrect_count?: number;
  unanswered_count?: number;
}

export interface SessionResults {
  session_id: string;
  quiz_title: string;
  status: SessionStatus;
  mode: SessionMode;
  classroom_name: string | null;
  ended_at: string | null;
  total_questions: number;
  participant_count: number;
  average_score: number | null;
  leaderboard: LeaderboardEntry[];
  me: {
    rank: number;
    score: number;
    correct_count: number;
    incorrect_count: number;
    unanswered_count: number;
    time_taken_seconds?: number | null;
  } | null;
  review?: ReviewItem[] | null;
}

// Student results list row.
export interface MyLiveResult {
  session_id: string;
  quiz_title: string;
  ended_at: string | null;
  score: number;
  total_questions: number;
  rank: number;
  participant_count: number;
  // From get_my_result_history (null when unknown / quiz or classroom deleted).
  topic?: string | null;
  difficulty?: string | null;
  classroom_id?: string | null;
  classroom_name?: string | null;
  time_taken_seconds?: number | null;
}

// A live quiz in one of the student's classrooms that they have not joined.
export interface ClassroomLiveSession {
  session_id: string;
  quiz_title: string;
  classroom_id: string;
  classroom_name: string;
  status: "waiting" | "active";
  room_code: string;
  total_questions: number;
  ends_at: string | null;
}

// Student's waiting/active participation (for "resume").
export interface ActiveParticipation {
  id: string;
  quiz_title: string;
  status: SessionStatus;
}
