// Student performance figures, computed only from the student's own real
// results (no estimates or placeholder numbers).
import type { Ionicons } from "@expo/vector-icons";

import type { MyLiveResult } from "@/types/session.types";

const percent = (r: MyLiveResult) =>
  r.total_questions > 0 ? (r.score / r.total_questions) * 100 : 0;
const avgOf = (list: MyLiveResult[]) =>
  list.length ? Math.round(list.reduce((sum, r) => sum + percent(r), 0) / list.length) : null;

// A podium or win only counts when someone else took part too.
const competitive = (r: MyLiveResult) => r.participant_count >= 2;

export type Summary = {
  taken: number;
  avg: number | null;
  best: number | null;
  correct: number;
  questions: number;
  podiums: number;
  wins: number;
  // Average of the latest 3 minus the 3 before (needs 6 results).
  trend: number | null;
};

export function summarize(results: MyLiveResult[]): Summary {
  const chronological = [...results].reverse();
  const recent = chronological.slice(-3);
  const before = chronological.slice(-6, -3);
  const recentAvg = avgOf(recent);
  const beforeAvg = avgOf(before);

  return {
    taken: results.length,
    avg: avgOf(results),
    best: results.length ? Math.round(Math.max(...results.map(percent))) : null,
    correct: results.reduce((s, r) => s + r.score, 0),
    questions: results.reduce((s, r) => s + r.total_questions, 0),
    podiums: results.filter((r) => competitive(r) && r.rank <= 3).length,
    wins: results.filter((r) => competitive(r) && r.rank === 1).length,
    trend:
      before.length === 3 && recentAvg !== null && beforeAvg !== null ? recentAvg - beforeAvg : null,
  };
}

export type Achievement = {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  earned: boolean;
  // Progress toward the goal, shown while locked.
  current: number;
  target: number;
};

export function achievements(results: MyLiveResult[]): Achievement[] {
  const s = summarize(results);
  const perfect = results.some((r) => r.total_questions > 0 && r.score === r.total_questions);
  const make = (
    id: string,
    icon: Achievement["icon"],
    title: string,
    description: string,
    current: number,
    target: number,
  ): Achievement => ({ id, icon, title, description, current: Math.min(current, target), target, earned: current >= target });

  return [
    make("first", "flag-outline", "First Steps", "Complete your first live quiz", s.taken, 1),
    make("regular", "repeat-outline", "Quiz Regular", "Complete 5 live quizzes", s.taken, 5),
    make("dedicated", "library-outline", "Dedicated Learner", "Complete 10 live quizzes", s.taken, 10),
    make("podium", "podium-outline", "Podium Finish", "Finish in the top 3 of a quiz", s.podiums, 1),
    make("champion", "trophy-outline", "Champion", "Finish #1 in a quiz", s.wins, 1),
    make("perfect", "star-outline", "Perfect Score", "Answer every question correctly", perfect ? 1 : 0, 1),
    make(
      "achiever",
      "ribbon-outline",
      "High Achiever",
      "Average 80% or more over at least 3 quizzes",
      s.taken >= 3 && (s.avg ?? 0) >= 80 ? 3 : Math.min(s.taken, 2),
      3,
    ),
    make(
      "rising",
      "trending-up-outline",
      "On the Rise",
      "Improve your average over your last 3 quizzes",
      s.trend !== null && s.trend > 0 ? 6 : Math.min(s.taken, 5),
      6,
    ),
  ];
}

export type TopicStat = { topic: string; taken: number; avg: number };

// Per-topic average; falls back to the quiz title when the topic is unknown.
export function topicStats(results: MyLiveResult[]): TopicStat[] {
  const groups = new Map<string, { label: string; list: MyLiveResult[] }>();
  for (const r of results) {
    const label = (r.topic ?? r.quiz_title).trim();
    const key = label.toLowerCase();
    const group = groups.get(key) ?? { label, list: [] };
    group.list.push(r);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ label, list }) => ({ topic: label, taken: list.length, avg: avgOf(list) ?? 0 }))
    .sort((a, b) => b.avg - a.avg || b.taken - a.taken);
}

export function shareMessage(r: MyLiveResult) {
  const p = Math.round(percent(r));
  const rank = competitive(r) ? ` and ranked #${r.rank} of ${r.participant_count}` : "";
  return `I scored ${r.score}/${r.total_questions} (${p}%)${rank} in "${r.quiz_title}" on Quizora AI!`;
}
