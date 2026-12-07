// Applies one pushed participant row to the live leaderboard, locally.
// Ranking mirrors get_live_leaderboard: submitted students first, by score
// (high to low) then time taken (low to high); equal score and time share a
// rank. Others follow by answered count, then name.
import type { LiveLeaderboardEntry, LiveParticipantUpdate } from "@/types/session.types";

function rankAndSort(entries: LiveLeaderboardEntry[]): LiveLeaderboardEntry[] {
  const submitted = entries
    .filter((e) => e.submitted)
    .sort(
      (a, b) =>
        (b.score ?? 0) - (a.score ?? 0) ||
        (a.time_taken_seconds ?? Infinity) - (b.time_taken_seconds ?? Infinity),
    );

  const ranked = submitted.map((entry, i) => {
    const prev = submitted[i - 1];
    return { entry, tie: !!prev && prev.score === entry.score && prev.time_taken_seconds === entry.time_taken_seconds };
  });
  let rank = 0;
  const rankOf = new Map<LiveLeaderboardEntry, number>();
  ranked.forEach(({ entry, tie }, i) => {
    if (!tie) rank = i + 1;
    rankOf.set(entry, rank);
  });

  const waiting = entries
    .filter((e) => !e.submitted)
    .sort(
      (a, b) =>
        b.answered_count - a.answered_count || a.display_name.localeCompare(b.display_name),
    );

  return [
    ...submitted.map((e) => ({ ...e, rank: rankOf.get(e) ?? null })),
    ...waiting.map((e) => ({ ...e, rank: null })),
  ];
}

export function applyParticipantUpdate(
  entries: LiveLeaderboardEntry[],
  update: LiveParticipantUpdate,
): LiveLeaderboardEntry[] {
  const index = entries.findIndex((e) => e.key === update.key);
  const previous = index >= 0 ? entries[index] : undefined;

  const next: LiveLeaderboardEntry = {
    key: update.key,
    display_name: update.display_name,
    answered_count: update.answered_count,
    submitted: update.submitted,
    score: update.submitted ? update.score : null,
    time_taken_seconds: update.submitted ? update.time_taken_seconds : null,
    is_me: previous?.is_me ?? false,
    rank: null,
  };

  const list = index >= 0 ? entries.map((e, i) => (i === index ? next : e)) : [...entries, next];
  return rankAndSort(list);
}

// Narrow runtime check for pushed payloads.
export function isParticipantUpdate(value: unknown): value is LiveParticipantUpdate {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === "string" &&
    typeof v.display_name === "string" &&
    typeof v.answered_count === "number" &&
    typeof v.submitted === "boolean"
  );
}
