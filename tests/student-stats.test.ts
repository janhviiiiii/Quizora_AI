import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { achievements, shareMessage, summarize, topicStats } from "@/lib/student-stats";
import type { MyLiveResult } from "@/types/session.types";

let n = 0;
const result = (score: number, total: number, extra: Partial<MyLiveResult> = {}): MyLiveResult => ({
  session_id: `s${++n}`,
  quiz_title: "Quiz",
  ended_at: null,
  score,
  total_questions: total,
  rank: 1,
  participant_count: 1,
  ...extra,
});

describe("summarize", () => {
  test("returns nulls when there are no results", () => {
    const s = summarize([]);
    assert.equal(s.taken, 0);
    assert.equal(s.avg, null);
    assert.equal(s.best, null);
    assert.equal(s.trend, null);
  });

  test("averages percentages, not raw scores", () => {
    // 5/10 = 50% and 3/3 = 100% → 75%, even though quizzes differ in length.
    const s = summarize([result(5, 10), result(3, 3)]);
    assert.equal(s.avg, 75);
    assert.equal(s.best, 100);
    assert.equal(s.correct, 8);
    assert.equal(s.questions, 13);
  });

  test("podiums and wins only count when someone else took part", () => {
    const s = summarize([
      result(5, 5, { rank: 1, participant_count: 1 }), // alone: not a win
      result(4, 5, { rank: 1, participant_count: 6 }),
      result(3, 5, { rank: 3, participant_count: 6 }),
      result(2, 5, { rank: 4, participant_count: 6 }),
    ]);
    assert.equal(s.wins, 1);
    assert.equal(s.podiums, 2);
  });

  test("trend compares the latest 3 results with the 3 before (newest first)", () => {
    const newestFirst = [result(9, 10), result(9, 10), result(9, 10), result(6, 10), result(6, 10), result(6, 10)];
    assert.equal(summarize(newestFirst).trend, 30);
    assert.equal(summarize(newestFirst.slice(0, 5)).trend, null);
  });
});

describe("achievements", () => {
  test("first quiz and perfect score unlock; progress is capped at the target", () => {
    const list = achievements([result(5, 5)]);
    const byId = Object.fromEntries(list.map((a) => [a.id, a]));
    assert.equal(byId.first.earned, true);
    assert.equal(byId.perfect.earned, true);
    assert.equal(byId.regular.earned, false);
    assert.equal(byId.regular.current, 1);
    assert.equal(byId.first.current, 1);
  });

  test("High Achiever needs at least 3 quizzes averaging 80%+", () => {
    const two = achievements([result(10, 10), result(10, 10)]).find((a) => a.id === "achiever");
    const three = achievements([result(10, 10), result(8, 10), result(9, 10)]).find((a) => a.id === "achiever");
    assert.equal(two?.earned, false);
    assert.equal(three?.earned, true);
  });
});

describe("topicStats", () => {
  test("groups by topic case-insensitively and falls back to the quiz title", () => {
    const stats = topicStats([
      result(10, 10, { topic: "Biology" }),
      result(5, 10, { topic: "biology " }),
      result(2, 10, { topic: null, quiz_title: "Algebra" }),
    ]);
    assert.deepEqual(stats, [
      { topic: "Biology", taken: 2, avg: 75 },
      { topic: "Algebra", taken: 1, avg: 20 },
    ]);
  });
});

describe("shareMessage", () => {
  test("mentions the rank only for quizzes with other participants", () => {
    assert.equal(
      shareMessage(result(4, 5, { quiz_title: "Cells", rank: 2, participant_count: 8 })),
      'I scored 4/5 (80%) and ranked #2 of 8 in "Cells" on Quizora AI!',
    );
    assert.equal(
      shareMessage(result(4, 5, { quiz_title: "Cells", participant_count: 1 })),
      'I scored 4/5 (80%) in "Cells" on Quizora AI!',
    );
  });
});
