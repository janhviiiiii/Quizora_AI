// Shared quiz limits and client-side validation.
// Limits mirror the database CHECK constraints and the generate-quiz Edge Function.
import type { Difficulty, MCQQuestion, QuizDraft } from "@/types/quiz.types";

export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];
export const AI_QUESTION_COUNTS = [3, 5, 10] as const;
export const DEFAULT_AI_QUESTION_COUNT = 5;
export const TIME_PER_QUESTION_OPTIONS = [10, 15, 20, 30, 45, 60, 90] as const;
export const DEFAULT_TIME_PER_QUESTION = 30;

export const LIMITS = {
  title: 150,
  topic: 300,
  subtopics: 300,
  instructions: 300,
  questionText: 1000,
  option: 300,
  explanation: 2000,
  maxQuestions: 50,
  minTime: 5,
  maxTime: 300,
} as const;

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function createEmptyQuestion(): MCQQuestion {
  return {
    question_text: "",
    options: ["", "", "", ""],
    correct_answer: 0,
    explanation: "",
  };
}

export function createEmptyDraft(): QuizDraft {
  return {
    title: "",
    topic: "",
    difficulty: "medium",
    time_per_question: DEFAULT_TIME_PER_QUESTION,
    questions: [createEmptyQuestion()],
  };
}

// Returns the first validation error, or null when the draft can be saved.
export function validateQuizDraft(draft: QuizDraft): string | null {
  const title = draft.title.trim();
  const topic = draft.topic.trim();

  if (!title) return "Please enter a quiz title.";
  if (title.length > LIMITS.title)
    return `Title cannot exceed ${LIMITS.title} characters.`;
  if (!topic) return "Please enter a topic.";
  if (topic.length > LIMITS.topic)
    return `Topic cannot exceed ${LIMITS.topic} characters.`;
  if (!DIFFICULTIES.includes(draft.difficulty))
    return "Please select a difficulty level.";
  if (
    !Number.isInteger(draft.time_per_question) ||
    draft.time_per_question < LIMITS.minTime ||
    draft.time_per_question > LIMITS.maxTime
  )
    return `Time per question must be between ${LIMITS.minTime} and ${LIMITS.maxTime} seconds.`;

  if (draft.questions.length === 0) return "Add at least one question.";
  if (draft.questions.length > LIMITS.maxQuestions)
    return `A quiz can have at most ${LIMITS.maxQuestions} questions.`;

  const seenQuestions = new Set<string>();

  for (let i = 0; i < draft.questions.length; i++) {
    const q = draft.questions[i];
    const label = `Question ${i + 1}`;
    const text = q.question_text.trim();

    if (!text) return `${label}: please enter the question text.`;
    if (text.length > LIMITS.questionText)
      return `${label}: question text cannot exceed ${LIMITS.questionText} characters.`;
    if (seenQuestions.has(text.toLowerCase()))
      return `${label}: this question is a duplicate.`;
    seenQuestions.add(text.toLowerCase());

    if (q.options.length !== 4) return `${label}: exactly 4 options are required.`;

    const options = q.options.map((o) => o.trim());
    if (options.some((o) => !o)) return `${label}: all 4 options are required.`;
    if (options.some((o) => o.length > LIMITS.option))
      return `${label}: options cannot exceed ${LIMITS.option} characters.`;
    if (new Set(options.map((o) => o.toLowerCase())).size !== 4)
      return `${label}: all options must be different.`;

    if (!Number.isInteger(q.correct_answer) || q.correct_answer < 0 || q.correct_answer > 3)
      return `${label}: please select the correct answer.`;
    if (q.explanation.trim().length > LIMITS.explanation)
      return `${label}: explanation cannot exceed ${LIMITS.explanation} characters.`;
  }

  return null;
}
