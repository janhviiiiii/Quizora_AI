// Manual quiz creation using the shared quiz editor.
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import QuizEditor from "@/components/quiz/QuizEditor";
import { createEmptyDraft } from "@/features/quiz/quiz.validation";
import { styles } from "@/features/teacher/generate.styles";
import { quizService } from "@/services/quiz.service";
import type { QuizDraft } from "@/types/quiz.types";

export default function ManualQuizScreen() {
  const router = useRouter();
  const [initialDraft] = useState(createEmptyDraft);

  const handleSave = async (draft: QuizDraft) => {
    const id = await quizService.createQuiz(draft);
    router.replace(`/(teacher)/quiz/${id}?saved=1` as never);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Create Quiz Manually</Text>
        <Text style={styles.subtitle}>
          Enter quiz details, add questions and mark the correct answers.
        </Text>
      </View>

      <QuizEditor
        initialDraft={initialDraft}
        submitLabel="Save Quiz"
        onSubmit={handleSave}
      />
    </ScrollView>
  );
}
