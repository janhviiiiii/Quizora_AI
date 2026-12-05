// Answer option row for live quizzes. Icon, letter and text share a 24px
// line box (same alignment as the quiz editor) on Android and web.
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";

type Props = {
  index: number;
  text: string;
  selected?: boolean;
  correct?: boolean; // review only
  wrong?: boolean; // review only: the student's incorrect choice
  disabled?: boolean;
  onPress?: () => void;
};

export default function LiveOptionRow({
  index,
  text,
  selected,
  correct,
  wrong,
  disabled,
  onPress,
}: Props) {
  const letter = String.fromCharCode(65 + index);

  const icon = correct
    ? "checkmark-circle"
    : wrong
      ? "close-circle"
      : selected
        ? "radio-button-on"
        : "ellipse-outline";
  const iconColor = correct ? "#4ADE80" : wrong ? "#F87171" : selected ? "#B69AFF" : "#AAAAAA";

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: !!selected, disabled }}
      accessibilityLabel={`Option ${letter}: ${text}`}
      style={({ pressed }) => [
        styles.optionRow,
        correct && styles.correctOption,
        wrong && { backgroundColor: "#321B1B", borderColor: "#F87171" },
        selected && !correct && !wrong && { backgroundColor: "#2A203B", borderColor: "#B69AFF" },
        disabled && onPress && !selected && { opacity: 0.6 },
        pressed && onPress && !disabled && { opacity: 0.8 },
      ]}
    >
      <View style={styles.optionControl}>
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>
      <Text style={styles.optionLetter}>{letter}.</Text>
      <Text style={[styles.optionInput, { height: undefined }]}>{text}</Text>
    </Pressable>
  );
}
