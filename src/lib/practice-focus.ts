// Hands a remedial-practice request from Results & Analytics to the Generate
// screen. Kept in memory (not in the URL) because the question list is long;
// it is read once. After a full page reload the Generate screen simply opens
// in its normal mode.
import type { Difficulty } from "@/types/quiz.types";

export type PracticeItem = { text: string; correctAnswer: string; correctRate: number };

export type PracticeRequest = {
  sourceTitle: string;
  topic: string;
  difficulty: Difficulty;
  items: PracticeItem[];
};

// Limits shared with the generate-quiz Edge Function.
export const PRACTICE_LIMITS = { items: 10, itemLength: 600 };

// Only the latest request is kept; the Generate screen looks it up by the
// token passed in its URL (?practice=<token>), so ordinary visits are unaffected.
let pending: { token: string; request: PracticeRequest } | null = null;

export function setPracticeRequest(request: PracticeRequest): string {
  const token = Date.now().toString(36);
  pending = { token, request: { ...request, items: request.items.slice(0, PRACTICE_LIMITS.items) } };
  return token;
}

export function getPracticeRequest(token: string | undefined): PracticeRequest | null {
  return token && pending?.token === token ? pending.request : null;
}

// Text sent to the AI for one missed question.
export function focusText(item: PracticeItem) {
  const text = `${item.text} (correct answer: ${item.correctAnswer})`;
  return text.length > PRACTICE_LIMITS.itemLength
    ? `${text.slice(0, PRACTICE_LIMITS.itemLength - 1)}…`
    : text;
}
