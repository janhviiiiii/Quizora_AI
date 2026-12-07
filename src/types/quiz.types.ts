// MCQ and quiz interfaces (match public.quizzes / public.questions)
export type Difficulty = "easy" | "medium" | "hard";

export interface MCQQuestion {
  question_text: string;
  options: string[];
  correct_answer: number;
  explanation: string;
  // AI drafts only: warnings from the server's consistency checks.
  // Never saved; cleared when the teacher marks the question as checked.
  review_flags?: string[];
}

export interface GenerateQuizRequest {
  topic: string;
  subtopics?: string;
  difficulty: Difficulty;
  count: number;
  // Practice mode: missed questions (with correct answers) to re-test.
  focus?: string[];
  // Optional free-text requirements, e.g. audience, exam style, code snippets.
  instructions?: string;
  // true = new questions ("Generate again"); false = reuse an identical
  // request from earlier today without spending an AI generation.
  fresh?: boolean;
}

// Daily AI generation allowance (resets at midnight Pacific, Gemini's reset).
export interface AiQuota {
  used: number;
  limit: number;
  remaining: number;
  resets_at: string;
  cooldown_seconds?: number;
  paused?: boolean;
}

export interface GenerateQuizResponse {
  success: boolean;
  topic: string;
  difficulty: Difficulty;
  questions: MCQQuestion[];
  reused?: boolean;
  quota?: AiQuota;
}

export interface Quiz {
  id: string;
  teacher_id: string;
  title: string;
  topic: string;
  difficulty: Difficulty;
  time_per_question: number;
  created_at: string;
}

export interface QuizQuestion extends MCQQuestion {
  id: string;
  quiz_id: string;
  position: number;
  created_at: string;
}

// Quiz list row with its question count.
export interface QuizSummary extends Quiz {
  question_count: number;
}

export interface QuizWithQuestions extends Quiz {
  questions: QuizQuestion[];
}

// Editable quiz used by AI generation, manual creation and editing.
export interface QuizDraft {
  title: string;
  topic: string;
  difficulty: Difficulty;
  time_per_question: number;
  questions: MCQQuestion[];
}
