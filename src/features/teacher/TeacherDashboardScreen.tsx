// Display actual database statistics
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { useAuth } from "@/context/auth";
import { createTeacherStyles } from "@/features/teacher/teacher.styles";
import { usePalette } from "@/lib/colors";

const OVERVIEW_CARDS = [
  {
    title: "Total Quizzes",
    value: 0,
    icon: "book-outline" as const,
    tint: "#B69AFF",
    tintBg: "rgba(182, 154, 255, 0.14)",
  },
  {
    title: "Active Sessions",
    value: 0,
    icon: "radio-outline" as const,
    tint: "#3B82F6",
    tintBg: "rgba(59, 130, 246, 0.14)",
  },
  {
    title: "Total Participants",
    value: 0,
    icon: "people-outline" as const,
    tint: "#22C55E",
    tintBg: "rgba(34, 197, 94, 0.14)",
  },
  {
    title: "Completed Assessments",
    value: 0,
    icon: "checkmark-circle-outline" as const,
    tint: "#EAB308",
    tintBg: "rgba(234, 179, 8, 0.14)",
  },
] as const;

export default function TeacherDashboardScreen() {
  const c = usePalette();
  const s = createTeacherStyles(c);
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();

  const isDesktop = width >= 1100;
  const isTablet = width >= 680 && width < 1100;
  const teacherName = user?.fullname?.trim() || "Teacher";

  const statWidth = isDesktop ? "23.8%" : isTablet ? "48.8%" : "100%";
  const actionWidth = isTablet || isDesktop ? "32%" : "100%";

  return (
    <ScrollView
      contentContainerStyle={{
        paddingHorizontal: isDesktop ? 32 : 16,
        paddingVertical: 24,
        paddingBottom: 40,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.pageWrap}>
        {/* Welcome Section */}
        <View
          style={[
            s.welcomeCard,
            isTablet || isDesktop
              ? {
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }
              : null,
          ]}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text
              style={{
                color: c.primary,
                fontWeight: "900",
                fontSize: 12,
                letterSpacing: 1.5,
              }}
            >
              QUIZORA AI · TEACHER
            </Text>
            <Text
              style={{
                color: c.text,
                fontSize: isDesktop ? 28 : 23,
                fontWeight: "900",
              }}
            >
              Welcome back, {teacherName}!
            </Text>
            <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>
              Create quizzes, manage assessments, and track student performance.
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/(teacher)/generate" as never)}
            style={s.primaryBtn}
            accessibilityRole="button"
          >
            <Ionicons name="sparkles-outline" size={18} color="#17121F" />
            <Text style={{ color: "#17121F", fontWeight: "800", fontSize: 15 }}>
              Generate Quiz
            </Text>
          </Pressable>
        </View>

        {/* Overview Cards */}
        <View style={s.grid}>
          {OVERVIEW_CARDS.map((card) => (
            <View key={card.title} style={[s.statCard, { width: statWidth }]}>
              <View style={[s.statIcon, { backgroundColor: card.tintBg }]}>
                <Ionicons name={card.icon} size={21} color={card.tint} />
              </View>
              <Text style={{ color: c.text, fontSize: 27, fontWeight: "900" }}>
                {card.value}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>{card.title}</Text>
            </View>
          ))}
        </View>

        {/* Quick Actions */}
        <View style={{ gap: 12 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "800" }}>
            Quick Actions
          </Text>

          <View style={s.grid}>
            <Pressable
              onPress={() => router.push("/(teacher)/generate" as never)}
              style={[s.primaryBtn, { width: actionWidth }]}
            >
              <Ionicons name="sparkles-outline" size={18} color="#17121F" />
              <Text style={{ color: "#17121F", fontWeight: "800" }}>
                Generate AI Quiz
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push("/(teacher)/sessions" as never)}
              style={[s.secondaryBtn, { width: actionWidth }]}
            >
              <Ionicons name="play-outline" size={18} color={c.primary} />
              <Text style={{ color: c.text, fontWeight: "700" }}>
                Start Live Session
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push("/(teacher)/results" as never)}
              style={[s.secondaryBtn, { width: actionWidth }]}
            >
              <Ionicons name="bar-chart-outline" size={18} color={c.primary} />
              <Text style={{ color: c.text, fontWeight: "700" }}>
                View Results
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Recent Quizzes & Recent Live Sessions */}
        <View
          style={{
            flexDirection: isDesktop ? "row" : "column",
            gap: 18,
          }}
        >
          <View style={s.sectionCard}>
            <View style={s.sectionHeader}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: "800" }}>
                Recent Quizzes
              </Text>
              <Pressable
                onPress={() => router.push("/(teacher)/quizzes" as never)}
              >
                <Text
                  style={{ color: c.primary, fontWeight: "700", fontSize: 13 }}
                >
                  View all
                </Text>
              </Pressable>
            </View>

            <View style={s.emptyBox}>
              <View style={s.emptyIcon}>
                <Ionicons name="book-outline" size={20} color={c.primary} />
              </View>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
                No quizzes yet
              </Text>
              <Text
                style={{
                  color: c.muted,
                  fontSize: 13,
                  textAlign: "center",
                  lineHeight: 19,
                }}
              >
                Your AI-generated quizzes will appear here once you create them.
              </Text>
            </View>
          </View>

          <View style={s.sectionCard}>
            <View style={s.sectionHeader}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: "800" }}>
                Recent Live Sessions
              </Text>
              <Pressable
                onPress={() => router.push("/(teacher)/sessions" as never)}
              >
                <Text
                  style={{ color: c.primary, fontWeight: "700", fontSize: 13 }}
                >
                  View all
                </Text>
              </Pressable>
            </View>

            <View style={s.emptyBox}>
              <View style={s.emptyIcon}>
                <Ionicons name="radio-outline" size={20} color={c.primary} />
              </View>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
                No live sessions yet
              </Text>
              <Text
                style={{
                  color: c.muted,
                  fontSize: 13,
                  textAlign: "center",
                  lineHeight: 19,
                }}
              >
                Recent quiz sessions and participant activity will appear here
                after you host a session.
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
