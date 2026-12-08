// Live leaderboard: finalized participants are ranked by score, then by time
// taken; others show answered-question progress only.
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { ProgressBar, PulseDot } from "@/components/live/motion";
import { styles } from "@/features/teacher/generate.styles";
import { formatTimeTaken } from "@/services/session.service";
import type { LiveLeaderboardEntry } from "@/types/session.types";

const MEDALS = ["#F5C451", "#C9CED6", "#D08B5B"];

export default function LiveLeaderboard({
  entries,
  totalQuestions,
  live,
  title = "Live Leaderboard",
}: {
  entries: LiveLeaderboardEntry[];
  totalQuestions: number;
  live: boolean;
  title?: string;
}) {
  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Ionicons name="podium-outline" size={18} color="#B69AFF" />
          <Text style={[styles.sectionHeading, { fontSize: 16 }]}>{title}</Text>
        </View>
        {live ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <PulseDot />
            <Text style={{ color: "#4ADE80", fontSize: 12, fontWeight: "700" }}>LIVE</Text>
          </View>
        ) : null}
      </View>

      {entries.length === 0 ? (
        <Text style={styles.subtitle}>No participants yet.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {entries.map((entry, index) => {
            const medal =
              entry.rank !== null && entry.rank <= 3 ? MEDALS[entry.rank - 1] : null;
            return (
              <View
                key={`${entry.display_name}-${index}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: entry.is_me ? "#B69AFF" : "#262626",
                  backgroundColor: entry.is_me ? "#2A203B" : "#1C1C1C",
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: medal ? `${medal}22` : "#262626",
                  }}
                >
                  {entry.rank !== null ? (
                    <Text
                      style={{
                        color: medal ?? "#AAAAAA",
                        fontWeight: "900",
                        fontSize: 13,
                      }}
                    >
                      {entry.rank}
                    </Text>
                  ) : (
                    <Ionicons name="pencil" size={13} color="#777777" />
                  )}
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.quizTitle, { fontSize: 14 }]} numberOfLines={1}>
                    {entry.display_name}
                    {entry.is_me ? " (You)" : ""}
                  </Text>
                  {entry.submitted ? (
                    <Text style={{ color: "#4ADE80", fontSize: 11, fontWeight: "600" }}>
                      Submitted
                      {formatTimeTaken(entry.time_taken_seconds)
                        ? ` · ${formatTimeTaken(entry.time_taken_seconds)}`
                        : ""}
                    </Text>
                  ) : (
                    <ProgressBar
                      value={totalQuestions > 0 ? entry.answered_count / totalQuestions : 0}
                      height={4}
                    />
                  )}
                </View>

                <Text
                  style={{
                    color: entry.submitted ? "#FFFFFF" : "#AAAAAA",
                    fontWeight: entry.submitted ? "900" : "600",
                    fontSize: entry.submitted ? 15 : 12,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {entry.submitted
                    ? `${entry.score ?? 0} pts`
                    : `${entry.answered_count}/${totalQuestions}`}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {live ? (
        <Text style={styles.hintText}>
          Points appear when a student submits. Equal scores are ranked by time taken.
        </Text>
      ) : null}
    </View>
  );
}
