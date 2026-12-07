// Question-wise performance: correct / incorrect / unanswered per question,
// shown as a labelled stacked bar (status colors always paired with counts).
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import type { QuestionStat } from "@/types/analytics.types";

const GOOD = "#4ADE80";
const BAD = "#F87171";
const NONE = "#5A5A5A";

function Segment({ count, total, color }: { count: number; total: number; color: string }) {
  if (count === 0 || total === 0) return null;
  return <View style={{ flex: count, backgroundColor: color, height: 8 }} />;
}

export default function QuestionStatsList({
  items,
  emptyText,
}: {
  items: QuestionStat[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 }}>
        <Ionicons name="checkmark-circle-outline" size={18} color={GOOD} />
        <Text style={{ color: "#AAAAAA", fontSize: 13, flexShrink: 1 }}>{emptyText}</Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        {[
          { c: GOOD, l: "Correct" },
          { c: BAD, l: "Incorrect" },
          { c: NONE, l: "Unanswered" },
        ].map((k) => (
          <View key={k.l} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: k.c }} />
            <Text style={{ color: "#AAAAAA", fontSize: 12 }}>{k.l}</Text>
          </View>
        ))}
      </View>

      {items.map((q) => (
        <View key={q.key} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <Text style={{ flex: 1, color: "#FFFFFF", fontWeight: "600", lineHeight: 20 }} numberOfLines={3}>
              {q.text}
            </Text>
            <Text style={{ color: "#FFFFFF", fontWeight: "800", fontVariant: ["tabular-nums"] }}>
              {Math.round(q.correctRate)}%
            </Text>
          </View>
          <View
            style={{ flexDirection: "row", gap: 2, borderRadius: 4, overflow: "hidden", backgroundColor: "#262626" }}
            accessibilityLabel={`${q.correct} correct, ${q.incorrect} incorrect, ${q.unanswered} unanswered of ${q.attempts}`}
          >
            <Segment count={q.correct} total={q.attempts} color={GOOD} />
            <Segment count={q.incorrect} total={q.attempts} color={BAD} />
            <Segment count={q.unanswered} total={q.attempts} color={NONE} />
          </View>
          <Text style={{ color: "#888888", fontSize: 12 }}>
            {q.correct} correct · {q.incorrect} incorrect · {q.unanswered} unanswered · {q.attempts}{" "}
            {q.attempts === 1 ? "attempt" : "attempts"}
            {q.sessions > 1 ? ` · ${q.sessions} sessions` : ""} · Answer:{" "}
            {String.fromCharCode(65 + q.correctAnswer)}
          </Text>
        </View>
      ))}
    </View>
  );
}
