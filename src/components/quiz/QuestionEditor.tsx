// Editable MCQ card shared by AI review, manual creation and quiz editing.
import { Ionicons } from "@expo/vector-icons";
import { memo, useState } from "react";
import {
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
} from "react-native";

import { LIMITS } from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import type { MCQQuestion } from "@/types/quiz.types";

const OPTION_LINE_BOX = 24;

// Multiline option input that grows with its content on Android, iOS and web
// (a web textarea does not auto-grow on its own).
function OptionInput(props: Omit<TextInputProps, "style" | "multiline">) {
  const [height, setHeight] = useState(OPTION_LINE_BOX);

  return (
    <TextInput
      {...props}
      multiline
      scrollEnabled={false}
      style={[styles.optionInput, { height }]}
      onContentSizeChange={(event) => {
        const next = Math.max(
          OPTION_LINE_BOX,
          Math.ceil(event.nativeEvent.contentSize.height),
        );
        setHeight((current) => (current === next ? current : next));
      }}
    />
  );
}

type Props = {
  index: number;
  question: MCQQuestion;
  disabled?: boolean;
  canRemove?: boolean;
  onChange: (index: number, question: MCQQuestion) => void;
  onRemove: (index: number) => void;
};

function QuestionEditor({
  index,
  question,
  disabled,
  canRemove = true,
  onChange,
  onRemove,
}: Props) {
  const update = (patch: Partial<MCQQuestion>) =>
    onChange(index, { ...question, ...patch });

  const updateOption = (optionIndex: number, value: string) =>
    update({
      options: question.options.map((option, i) =>
        i === optionIndex ? value : option,
      ),
    });

  const flags = question.review_flags ?? [];

  return (
    <View style={[styles.questionCard, flags.length > 0 && { borderColor: "#B98A1E" }]}>
      <View style={styles.questionHeader}>
        <Text style={styles.questionNumber}>Question {index + 1}</Text>

        {canRemove && (
          <TouchableOpacity
            disabled={disabled}
            onPress={() => onRemove(index)}
            accessibilityRole="button"
            accessibilityLabel={`Remove question ${index + 1}`}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={21} color="#F87171" />
          </TouchableOpacity>
        )}
      </View>

      {flags.length > 0 ? (
        <View
          style={{
            gap: 8,
            padding: 12,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: "#5C4A1A",
            backgroundColor: "#2A2210",
          }}
        >
          {flags.map((flag) => (
            <View key={flag} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
              <Ionicons name="warning-outline" size={16} color="#FBBF24" style={{ marginTop: 2 }} />
              <Text style={{ color: "#FBBF24", flexShrink: 1, lineHeight: 20 }}>{flag}</Text>
            </View>
          ))}
          <TouchableOpacity
            disabled={disabled}
            onPress={() => update({ review_flags: undefined })}
            accessibilityRole="button"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}
            hitSlop={6}
          >
            <Ionicons name="checkmark-done-outline" size={17} color="#4ADE80" />
            <Text style={{ color: "#4ADE80", fontWeight: "700" }}>I&apos;ve checked this question</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <TextInput
        style={[styles.input, styles.multilineInput]}
        multiline
        editable={!disabled}
        placeholder="Enter the question"
        placeholderTextColor="#777777"
        maxLength={LIMITS.questionText}
        value={question.question_text}
        onChangeText={(value) => update({ question_text: value })}
      />

      <Text style={styles.label}>Answer Options</Text>
      <Text style={styles.hintText}>Tap the circle to mark the correct answer.</Text>

      {question.options.map((option, optionIndex) => {
        const isCorrect = question.correct_answer === optionIndex;
        const letter = String.fromCharCode(65 + optionIndex);

        return (
          <View
            key={optionIndex}
            style={[styles.optionRow, isCorrect && styles.correctOption]}
          >
            <TouchableOpacity
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ checked: isCorrect }}
              accessibilityLabel={`Mark option ${letter} as correct`}
              onPress={() => update({ correct_answer: optionIndex })}
              hitSlop={8}
              style={styles.optionControl}
            >
              <Ionicons
                name={isCorrect ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={isCorrect ? "#4ADE80" : "#AAAAAA"}
              />
            </TouchableOpacity>

            <Text style={styles.optionLetter}>{letter}.</Text>

            <OptionInput
              editable={!disabled}
              placeholder={`Option ${letter}`}
              placeholderTextColor="#777777"
              maxLength={LIMITS.option}
              value={option}
              onChangeText={(value) => updateOption(optionIndex, value)}
            />
          </View>
        );
      })}

      <Text style={styles.label}>Explanation (optional)</Text>

      <TextInput
        style={[styles.input, styles.multilineInput]}
        multiline
        editable={!disabled}
        placeholder="Why is this the correct answer?"
        placeholderTextColor="#777777"
        maxLength={LIMITS.explanation}
        value={question.explanation}
        onChangeText={(value) => update({ explanation: value })}
      />
    </View>
  );
}

export default memo(QuestionEditor);
