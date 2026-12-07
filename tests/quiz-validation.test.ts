import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { LIMITS, createEmptyDraft, validateQuizDraft } from "@/features/quiz/quiz.validation";
import type { QuizDraft } from "@/types/quiz.types";

function validDraft(): QuizDraft {
  return {
    title: "Photosynthesis basics",
    topic: "Biology",
    difficulty: "medium",
    time_per_question: 30,
    questions: [
      {
        question_text: "Which gas do plants absorb?",
        options: ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"],
        correct_answer: 1,
        explanation: "",
      },
      {
        question_text: "Where does photosynthesis happen?",
        options: ["Roots", "Stem", "Chloroplasts", "Flowers"],
        correct_answer: 2,
        explanation: "",
      },
    ],
  };
}

describe("validateQuizDraft", () => {
  test("accepts a complete quiz", () => {
    assert.equal(validateQuizDraft(validDraft()), null);
  });

  test("rejects the empty starter draft", () => {
    assert.equal(validateQuizDraft(createEmptyDraft()), "Please enter a quiz title.");
  });

  test("requires a topic", () => {
    const d = validDraft();
    d.topic = "   ";
    assert.equal(validateQuizDraft(d), "Please enter a topic.");
  });

  test("enforces the title length limit", () => {
    const d = validDraft();
    d.title = "x".repeat(LIMITS.title + 1);
    assert.match(validateQuizDraft(d) ?? "", /cannot exceed 150/);
  });

  test("keeps time per question within 5–300 seconds", () => {
    for (const t of [4, 301, 12.5]) {
      const d = validDraft();
      d.time_per_question = t;
      assert.match(validateQuizDraft(d) ?? "", /between 5 and 300/, `time ${t}`);
    }
  });

  test("rejects duplicate questions, ignoring case and spaces", () => {
    const d = validDraft();
    d.questions[1] = { ...d.questions[0], question_text: "  which GAS do plants absorb?  " };
    assert.equal(validateQuizDraft(d), "Question 2: this question is a duplicate.");
  });

  test("requires four different, non-empty options", () => {
    const blank = validDraft();
    blank.questions[0].options[3] = " ";
    assert.equal(validateQuizDraft(blank), "Question 1: all 4 options are required.");

    const repeated = validDraft();
    repeated.questions[0].options = ["A", "B", "c", "C"];
    assert.equal(validateQuizDraft(repeated), "Question 1: all options must be different.");
  });

  test("requires a correct answer index from 0 to 3", () => {
    const d = validDraft();
    d.questions[0].correct_answer = 4;
    assert.equal(validateQuizDraft(d), "Question 1: please select the correct answer.");
  });

  test("allows at most 50 questions", () => {
    const d = validDraft();
    d.questions = Array.from({ length: LIMITS.maxQuestions + 1 }, (_, i) => ({
      question_text: `Question ${i}`,
      options: ["A", "B", "C", "D"],
      correct_answer: 0,
      explanation: "",
    }));
    assert.equal(validateQuizDraft(d), "A quiz can have at most 50 questions.");
  });
});
