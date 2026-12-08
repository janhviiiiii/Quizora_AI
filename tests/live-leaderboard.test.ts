import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { applyParticipantUpdate, isParticipantUpdate } from "@/lib/live-leaderboard";
import type { LiveLeaderboardEntry, LiveParticipantUpdate } from "@/types/session.types";

const update = (u: Partial<LiveParticipantUpdate> & { key: string }): LiveParticipantUpdate => ({
  display_name: u.key,
  answered_count: 0,
  submitted: false,
  score: null,
  time_taken_seconds: null,
  ...u,
} as LiveParticipantUpdate);

function board(...updates: LiveParticipantUpdate[]): LiveLeaderboardEntry[] {
  return updates.reduce<LiveLeaderboardEntry[]>((list, u) => applyParticipantUpdate(list, u), []);
}

describe("live leaderboard", () => {
  test("ranks by score, then by faster time", () => {
    const list = board(
      update({ key: "slow", submitted: true, score: 8, time_taken_seconds: 90, answered_count: 10 }),
      update({ key: "fast", submitted: true, score: 8, time_taken_seconds: 40, answered_count: 10 }),
      update({ key: "top", submitted: true, score: 10, time_taken_seconds: 120, answered_count: 10 }),
    );
    assert.deepEqual(list.map((e) => [e.key, e.rank]), [
      ["top", 1],
      ["fast", 2],
      ["slow", 3],
    ]);
  });

  test("equal score and time share a rank, and the next rank is skipped", () => {
    const list = board(
      update({ key: "a", submitted: true, score: 5, time_taken_seconds: 30 }),
      update({ key: "b", submitted: true, score: 5, time_taken_seconds: 30 }),
      update({ key: "c", submitted: true, score: 3, time_taken_seconds: 10 }),
    );
    assert.deepEqual(list.map((e) => e.rank), [1, 1, 3]);
  });

  test("students still answering are listed after, unranked, by progress", () => {
    const list = board(
      update({ key: "Zed", answered_count: 2 }),
      update({ key: "done", submitted: true, score: 1, time_taken_seconds: 50 }),
      update({ key: "Amy", answered_count: 2 }),
      update({ key: "Bo", answered_count: 5 }),
    );
    assert.deepEqual(list.map((e) => [e.key, e.rank]), [
      ["done", 1],
      ["Bo", null],
      ["Amy", null],
      ["Zed", null],
    ]);
  });

  test("an update replaces the student's row and keeps the 'me' flag", () => {
    const start: LiveLeaderboardEntry[] = [
      { key: "me", display_name: "Me", answered_count: 1, submitted: false, score: null, is_me: true, rank: null },
    ];
    const list = applyParticipantUpdate(start, update({ key: "me", display_name: "Me", submitted: true, score: 4, time_taken_seconds: 20, answered_count: 5 }));
    assert.equal(list.length, 1);
    assert.equal(list[0].is_me, true);
    assert.equal(list[0].rank, 1);
    assert.equal(list[0].score, 4);
  });

  test("score is hidden until the student submits", () => {
    const [entry] = board(update({ key: "x", submitted: false, score: 7, answered_count: 3 }));
    assert.equal(entry.score, null);
  });

  test("isParticipantUpdate rejects malformed broadcast payloads", () => {
    assert.equal(isParticipantUpdate(update({ key: "ok" })), true);
    assert.equal(isParticipantUpdate(null), false);
    assert.equal(isParticipantUpdate({ key: 1, display_name: "x", answered_count: 0, submitted: false }), false);
    assert.equal(isParticipantUpdate({ key: "k", display_name: "x", answered_count: "3", submitted: false }), false);
  });
});
