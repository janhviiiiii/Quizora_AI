// Per-question review shown to a student only after the session has ended.
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import LiveOptionRow from "@/components/live/LiveOptionRow";
import { styles } from "@/features/teacher/generate.styles";
import type { ReviewItem } from "@/types/session.types";

export default function AnswerReview({ items }: { items: ReviewItem[] }) {
  if (items.length === 0) return null;

  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.sectionHeading}>Answer Review</Text>
      {items.map((item) => {
        const unanswered = item.selected_option === null;
        const correct = item.selected_option === item.correct_answer;
        const status = unanswered
          ? { icon: "remove-circle-outline" as const, color: "#AAAAAA", text: "Not answered" }
          : correct
            ? { icon: "checkmark-circle" as const, color: "#4ADE80", text: "Correct" }
            : { icon: "close-circle" as const, color: "#F87171", text: "Incorrect" };

        return (
          <View key={item.number} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.questionNumber}>Question {item.number}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name={status.icon} size={18} color={status.color} />
                <Text style={{ color: status.color, fontWeight: "700", fontSize: 13 }}>
                  {status.text}
                </Text>
              </View>
            </View>
            <Text style={[styles.quizTitle, { fontSize: 16 }]}>{item.question_text}</Text>
            {item.options.map((option, i) => (
              <LiveOptionRow
                key={i}
                index={i}
                text={option}
                correct={i === item.correct_answer}
                wrong={i === item.selected_option && i !== item.correct_answer}
              />
            ))}
            {item.explanation ? (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                <Ionicons name="bulb-outline" size={16} color="#B69AFF" style={{ marginTop: 2 }} />
                <Text style={[styles.subtitle, { flex: 1 }]}>{item.explanation}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
