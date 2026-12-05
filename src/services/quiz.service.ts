// Quiz database operations (Supabase). Ownership and role checks are enforced
// server-side by RLS policies and the quiz RPC functions.
import { supabase } from "@/lib/supabase";

import type {
  QuizDraft,
  QuizSummary,
  QuizWithQuestions,
} from "@/types/quiz.types";

const QUIZ_COLUMNS =
  "id, teacher_id, title, topic, difficulty, time_per_question, created_at";

const QUESTION_COLUMNS =
  "id, quiz_id, position, question_text, options, correct_answer, explanation, created_at";

type DbError = { code?: string; message?: string } | null;

// Converts Supabase/Postgres errors into user-friendly messages.
function toError(error: DbError, fallback: string): Error {
  switch (error?.code) {
    case "42501":
      return new Error("You do not have permission to perform this action.");
    case "P0002":
      return new Error("Quiz not found.");
    case "23514":
      return new Error(
        "Some quiz details are invalid. Check that every question has 4 different, non-empty options.",
      );
    case "22023":
      return new Error(error.message || fallback);
    case "PGRST202":
    case "42P01":
      return new Error(
        "Quiz database is not set up yet. Please run the Supabase migrations.",
      );
    default:
      return new Error(error?.message || fallback);
  }
}

function toRpcParams(draft: QuizDraft) {
  return {
    p_title: draft.title.trim(),
    p_topic: draft.topic.trim(),
    p_difficulty: draft.difficulty,
    p_time_per_question: draft.time_per_question,
    p_questions: draft.questions.map((q) => ({
      question_text: q.question_text.trim(),
      options: q.options.map((o) => o.trim()),
      correct_answer: q.correct_answer,
      explanation: q.explanation.trim(),
    })),
  };
}

export const quizService = {
  // All quizzes owned by the signed-in teacher, newest first.
  async listQuizzes(): Promise<QuizSummary[]> {
    const { data, error } = await supabase
      .from("quizzes")
      .select(`${QUIZ_COLUMNS}, questions(count)`)
      .order("created_at", { ascending: false });

    if (error) throw toError(error, "Unable to load quizzes.");

    return (data ?? []).map(({ questions, ...quiz }) => ({
      ...(quiz as Omit<QuizSummary, "question_count">),
      question_count:
        (questions as { count: number }[] | null)?.[0]?.count ?? 0,
    }));
  },

  async getQuiz(id: string): Promise<QuizWithQuestions> {
    const { data, error } = await supabase
      .from("quizzes")
      .select(`${QUIZ_COLUMNS}, questions(${QUESTION_COLUMNS})`)
      .eq("id", id)
      .order("position", { referencedTable: "questions", ascending: true })
      .maybeSingle();

    if (error) throw toError(error, "Unable to load the quiz.");
    if (!data) throw new Error("Quiz not found.");

    return data as QuizWithQuestions;
  },

  // Atomic: quiz and all questions are saved together or not at all.
  async createQuiz(draft: QuizDraft): Promise<string> {
    const { data, error } = await supabase.rpc(
      "create_quiz_with_questions",
      toRpcParams(draft),
    );

    if (error) throw toError(error, "Unable to save the quiz.");
    return data as string;
  },

  // Atomic: replaces quiz details and all of its questions.
  async updateQuiz(id: string, draft: QuizDraft): Promise<void> {
    const { error } = await supabase.rpc("update_quiz_with_questions", {
      p_quiz_id: id,
      ...toRpcParams(draft),
    });

    if (error) throw toError(error, "Unable to update the quiz.");
  },

  // Questions are removed by ON DELETE CASCADE.
  async deleteQuiz(id: string): Promise<void> {
    const { data, error } = await supabase
      .from("quizzes")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw toError(error, "Unable to delete the quiz.");
    if (!data || data.length === 0) throw new Error("Quiz not found.");
  },
};
