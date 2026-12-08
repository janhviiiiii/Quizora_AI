// Single-choice chip row (difficulty, question count, time per question).
import { Text, TouchableOpacity, View } from "react-native";

import { styles } from "@/features/teacher/generate.styles";

type Props<T extends string | number> = {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  format?: (value: T) => string;
};

export default function ChipSelector<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
  format = String,
}: Props<T>) {
  return (
    <View style={styles.selectionRow}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <TouchableOpacity
            key={String(option)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            style={[styles.selectionButton, selected && styles.selectedButton]}
            onPress={() => onChange(option)}
          >
            <Text style={[styles.selectionText, selected && styles.selectedText]}>
              {format(option)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
