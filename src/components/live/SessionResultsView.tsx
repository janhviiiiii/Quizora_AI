// Results and leaderboard for a completed session (teacher or student view).
// Ranking: score first, then time taken (ties broken on the server).
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import AnswerReview from "@/components/live/AnswerReview";
import { styles } from "@/features/teacher/generate.styles";
import { formatTimeTaken } from "@/services/session.service";
import type { SessionResults } from "@/types/session.types";

const MEDALS = ["#F5C451", "#C9CED6", "#D08B5B"];

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={[styles.quizCard, { flexGrow: 1, flexBasis: 130, minWidth: 130 }]}>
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
  const myTime = formatTimeTaken(me?.time_taken_seconds);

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
            {myTime ? <StatCard label="Time taken" value={myTime} /> : null}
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

      <View style={{ gap: 2 }}>
        <Text style={styles.sectionHeading}>Leaderboard</Text>
        <Text style={styles.metaText}>Ranked by score, then by time taken.</Text>
      </View>

      {results.leaderboard.length === 0 ? (
        <View style={[styles.card, styles.centered]}>
          <Ionicons name="podium-outline" size={28} color="#B69AFF" />
          <Text style={styles.subtitle}>No participants.</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {results.leaderboard.map((entry, index) => {
            const medal = entry.rank <= 3 ? MEDALS[entry.rank - 1] : null;
            const time = formatTimeTaken(entry.time_taken_seconds);
            return (
              <View
                key={`${entry.rank}-${entry.display_name}-${index}`}
                style={[
                  styles.quizCard,
                  // Explicit single row: rank | name + details | score.
                  { flexDirection: "row", alignItems: "center", gap: 12 },
                  entry.is_me && { borderColor: "#B69AFF", backgroundColor: "#2A203B" },
                ]}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: medal ? `${medal}22` : "#262626",
                  }}
                >
                  {medal && entry.rank === 1 ? (
                    <Ionicons name="trophy" size={16} color={medal} />
                  ) : (
                    <Text style={{ color: medal ?? "#AAAAAA", fontSize: 14, fontWeight: "900" }}>
                      {entry.rank}
                    </Text>
                  )}
                </View>

                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={styles.quizTitle} numberOfLines={1}>
                    {entry.display_name}
                    {entry.is_me ? " (You)" : ""}
                  </Text>
                  {time ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Ionicons name="time-outline" size={12} color="#AAAAAA" />
                      <Text style={styles.metaText}>{time}</Text>
                    </View>
                  ) : null}
                  {asTeacher ? (
                    <Text style={styles.metaText}>
                      Correct {entry.correct_count} · Incorrect {entry.incorrect_count} ·
                      Unanswered {entry.unanswered_count}
                    </Text>
                  ) : null}
                </View>

                <Text
                  style={{
                    color: "#FFFFFF",
                    fontSize: 17,
                    fontWeight: "800",
                    fontVariant: ["tabular-nums"],
                    flexShrink: 0,
                  }}
                >
                  {entry.score}/{total}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {!asTeacher && results.review ? <AnswerReview items={results.review} /> : null}
    </View>
  );
}
