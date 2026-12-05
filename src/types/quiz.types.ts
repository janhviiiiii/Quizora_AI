// MCQ and quiz interfaces (match public.quizzes / public.questions)
export type Difficulty = "easy" | "medium" | "hard";

export interface MCQQuestion {
  question_text: string;
  options: string[];
  correct_answer: number;
  explanation: string;
}

export interface GenerateQuizRequest {
  topic: string;
  subtopics?: string;
  difficulty: Difficulty;
  count: number;
}

export interface GenerateQuizResponse {
  success: boolean;
  topic: string;
  difficulty: Difficulty;
  questions: MCQQuestion[];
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
