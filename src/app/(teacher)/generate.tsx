// Implement AI generation and question review
import { useLocalSearchParams } from "expo-router";

import GenerateQuizScreen from "@/features/teacher/GenerateQuizScreen";

export default function GeneratePage() {
  // A new practice request (?practice=<token>) remounts the screen with fresh state.
  const { practice } = useLocalSearchParams<{ practice?: string }>();
  return <GenerateQuizScreen key={practice ?? "default"} />;
}
