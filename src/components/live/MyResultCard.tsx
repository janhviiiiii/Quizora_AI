// One completed live quiz in the student's history.
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";
import type { MyLiveResult } from "@/types/session.types";

export default function MyResultCard({
  result,
  onPress,
}: {
  result: MyLiveResult;
  onPress: () => void;
}) {
  const percent =
    result.total_questions > 0
      ? Math.round((result.score / result.total_questions) * 100)
      : 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.quizCard, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.rowBetween}>
        <Text style={[styles.quizTitle, { flexShrink: 1 }]} numberOfLines={2}>
          {result.quiz_title}
        </Text>
        <Ionicons name="chevron-forward" size={18} color="#AAAAAA" />
      </View>
      <View style={styles.metaRow}>
        <Text style={[styles.metaText, { color: "#B69AFF", fontWeight: "700" }]}>
          {result.score} / {result.total_questions} ({percent}%)
        </Text>
        <Text style={styles.metaText}>
          Rank #{result.rank} of {result.participant_count}
        </Text>
        {result.ended_at ? (
          <Text style={styles.metaText}>
            {new Date(result.ended_at).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
