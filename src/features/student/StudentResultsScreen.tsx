// Student results: real attempts arrive with live quizzes (next phase).
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import StudentScreen from "@/components/student/StudentScreen";
import { styles } from "@/features/teacher/generate.styles";

export default function StudentResultsScreen() {
  return (
    <StudentScreen>
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Results</Text>
        <Text style={styles.subtitle}>Your quiz scores and history.</Text>
      </View>

      <View style={[styles.card, styles.centered]}>
        <Ionicons name="bar-chart-outline" size={30} color="#B69AFF" />
        <Text style={styles.sectionHeading}>No quiz attempts yet</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          Results will appear here after you participate in a live quiz.
        </Text>
      </View>
    </StudentScreen>
  );
}
