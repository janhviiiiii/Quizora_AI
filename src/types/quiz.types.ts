// Create MCQ and quiz interfaces
export type Difficulty = "easy" | "medium" | "hard";

export interface MCQQuestion {
  question_text: string;
  options: string[];
  correct_answer: number;
  explanation: string;
}

export interface GenerateQuizRequest {
  topic: string;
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