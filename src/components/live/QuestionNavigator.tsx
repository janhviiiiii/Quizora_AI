// Grid of question numbers: answered, unanswered and current states.
import { Pressable, Text, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";

export default function QuestionNavigator({
  count,
  answered,
  current,
  onSelect,
}: {
  count: number;
  answered: (index: number) => boolean;
  current: number;
  onSelect: (index: number) => void;
}) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Array.from({ length: count }, (_, i) => {
          const isCurrent = i === current;
          const isAnswered = answered(i);
          return (
            <Pressable
              key={i}
              onPress={() => onSelect(i)}
              accessibilityRole="button"
              accessibilityLabel={`Question ${i + 1}, ${isAnswered ? "answered" : "not answered"}`}
              accessibilityState={{ selected: isCurrent }}
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: isCurrent ? 2 : 1,
                borderColor: isCurrent ? "#E4D9FF" : isAnswered ? "#B69AFF" : "#333333",
                backgroundColor: isAnswered ? "#B69AFF" : "#1C1C1C",
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Text
                style={{
                  color: isAnswered ? "#17121F" : "#CCCCCC",
                  fontWeight: "800",
                  fontSize: 14,
                }}
              >
                {i + 1}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.metaRow}>
        <Legend color="#B69AFF" filled label="Answered" />
        <Legend color="#333333" label="Unanswered" />
        <Legend color="#E4D9FF" label="Current" />
      </View>
    </View>
  );
}

function Legend({ color, label, filled }: { color: string; label: string; filled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          borderWidth: 1.5,
          borderColor: color,
          backgroundColor: filled ? color : "transparent",
        }}
      />
      <Text style={styles.metaText}>{label}</Text>
    </View>
  );
}
