// Results and leaderboard for a completed session (teacher or student view).
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import AnswerReview from "@/components/live/AnswerReview";
import { styles } from "@/features/teacher/generate.styles";
import type { SessionResults } from "@/types/session.types";

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={[styles.quizCard, { flexGrow: 1, minWidth: 130 }]}>
      <Text style={styles.metaText}>{label}</Text>
      <Text style={styles.heading}>{value}</Text>
    </View>
  );
}

export default function SessionResultsView({
  results,
  asTeacher,
}: {
  results: SessionResults;
  asTeacher: boolean;
}) {
  const total = results.total_questions;
  const me = results.me;

  return (
    <View style={{ gap: 16 }}>
      {!asTeacher && me ? (
        <View style={styles.card}>
          <Text style={styles.sectionHeading}>Your Result</Text>
          <View style={styles.buttonRow}>
            <StatCard label="Score" value={`${me.score} / ${total}`} />
            <StatCard
              label="Percentage"
              value={`${total > 0 ? Math.round((me.score / total) * 100) : 0}%`}
            />
            <StatCard label="Rank" value={`#${me.rank} of ${results.participant_count}`} />
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaText, { color: "#4ADE80" }]}>
              Correct: {me.correct_count}
            </Text>
            <Text style={[styles.metaText, { color: "#F87171" }]}>
              Incorrect: {me.incorrect_count}
            </Text>
            <Text style={styles.metaText}>Unanswered: {me.unanswered_count}</Text>
          </View>
        </View>
      ) : null}

      {asTeacher ? (
        <View style={styles.buttonRow}>
          <StatCard label="Participants" value={results.participant_count} />
          <StatCard label="Questions" value={total} />
          <StatCard
            label="Average score"
            value={
              results.average_score !== null
                ? `${results.average_score} / ${total}`
                : "–"
            }
          />
        </View>
      ) : null}

      <Text style={styles.sectionHeading}>Leaderboard</Text>

      {results.leaderboard.length === 0 ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="podium-outline" size={28} color="#B69AFF" />
          <Text style={styles.subtitle}>No participants.</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {results.leaderboard.map((entry, index) => (
            <View
              key={`${entry.rank}-${entry.display_name}-${index}`}
              style={[
                styles.quizCard,
                styles.rowBetween,
                entry.is_me && { borderColor: "#B69AFF", backgroundColor: "#2A203B" },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 }}>
                <Text
                  style={{
                    color: entry.rank <= 3 ? "#B69AFF" : "#AAAAAA",
                    fontSize: 18,
                    fontWeight: "900",
                    minWidth: 36,
                  }}
                >
                  #{entry.rank}
                </Text>
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <Text style={styles.quizTitle}>
                    {entry.display_name}
                    {entry.is_me ? " (You)" : ""}
                  </Text>
                  {asTeacher ? (
                    <Text style={styles.metaText}>
                      Correct {entry.correct_count} · Incorrect {entry.incorrect_count} ·
                      Unanswered {entry.unanswered_count}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "800" }}>
                {entry.score} / {total}
              </Text>
            </View>
          ))}
        </View>
      )}

      {!asTeacher && results.review ? <AnswerReview items={results.review} /> : null}
    </View>
  );
}
