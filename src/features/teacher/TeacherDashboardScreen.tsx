// Teacher dashboard with statistics from the database.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { useAuth } from "@/context/auth";
import { capitalize } from "@/features/quiz/quiz.validation";
import { createTeacherStyles } from "@/features/teacher/teacher.styles";
import { usePalette } from "@/lib/colors";
import { quizService } from "@/services/quiz.service";
import { sessionService } from "@/services/session.service";
import type { QuizSummary } from "@/types/quiz.types";
import type { SessionSummary } from "@/types/session.types";

export default function TeacherDashboardScreen() {
  const c = usePalette();
  const s = createTeacherStyles(c);
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();

  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [recentSessions, setRecentSessions] = useState<SessionSummary[] | null>(null);
  const [sessionsError, setSessionsError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      sessionService
        .listSessions(3)
        .then((data) => {
          if (!active) return;
          setRecentSessions(data);
          setSessionsError("");
        })
        .catch((err) => {
          if (active) {
            setSessionsError(
              err instanceof Error ? err.message : "Unable to load live sessions.",
            );
          }
        });
      quizService
        .listQuizzes()
        .then((data) => {
          if (!active) return;
          setQuizzes(data);
          setLoadError("");
        })
        .catch((err) => {
          if (active) {
            setLoadError(err instanceof Error ? err.message : "Unable to load quizzes.");
          }
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const overviewCards = [
    {
      title: "Total Quizzes",
      value: quizzes?.length,
      icon: "book-outline" as const,
      tint: "#B69AFF",
      tintBg: "rgba(182, 154, 255, 0.14)",
    },
    {
      title: "Total Questions",
      value: quizzes?.reduce((sum, quiz) => sum + quiz.question_count, 0),
      icon: "help-circle-outline" as const,
      tint: "#3B82F6",
      tintBg: "rgba(59, 130, 246, 0.14)",
    },
  ];
  const recentQuizzes = quizzes?.slice(0, 3) ?? [];

  const isDesktop = width >= 1100;
  const isTablet = width >= 680 && width < 1100;
  const teacherName = user?.fullname?.trim() || "Teacher";

  const statWidth = isTablet || isDesktop ? "48.8%" : "100%";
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
          {overviewCards.map((card) => (
            <View key={card.title} style={[s.statCard, { width: statWidth }]}>
              <View style={[s.statIcon, { backgroundColor: card.tintBg }]}>
                <Ionicons name={card.icon} size={21} color={card.tint} />
              </View>
              {card.value === undefined ? (
                loadError ? (
                  <Text style={{ color: c.muted, fontSize: 27, fontWeight: "900" }}>
                    –
                  </Text>
                ) : (
                  <ActivityIndicator color={c.primary} style={{ alignSelf: "flex-start" }} />
                )
              ) : (
                <Text style={{ color: c.text, fontSize: 27, fontWeight: "900" }}>
                  {card.value}
                </Text>
              )}
              <Text style={{ color: c.muted, fontSize: 13 }}>{card.title}</Text>
            </View>
          ))}
        </View>

        {loadError ? (
          <Text style={{ color: c.danger, fontSize: 13 }}>{loadError}</Text>
        ) : null}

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
              onPress={() => router.push("/(teacher)/quiz/new" as never)}
              style={[s.secondaryBtn, { width: actionWidth }]}
            >
              <Ionicons name="create-outline" size={18} color={c.primary} />
              <Text style={{ color: c.text, fontWeight: "700" }}>
                Create Manually
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push("/(teacher)/quizzes" as never)}
              style={[s.secondaryBtn, { width: actionWidth }]}
            >
              <Ionicons name="book-outline" size={18} color={c.primary} />
              <Text style={{ color: c.text, fontWeight: "700" }}>
                My Quizzes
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

            {recentQuizzes.length > 0 ? (
              <View style={{ gap: 10 }}>
                {recentQuizzes.map((quiz) => (
                  <Pressable
                    key={quiz.id}
                    onPress={() =>
                      router.push(`/(teacher)/quiz/${quiz.id}` as never)
                    }
                    style={({ pressed }) => ({
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: c.border,
                      backgroundColor: c.surface,
                      gap: 4,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <Text
                      style={{ color: c.text, fontWeight: "700" }}
                      numberOfLines={1}
                    >
                      {quiz.title}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                      {capitalize(quiz.difficulty)} · {quiz.question_count}{" "}
                      {quiz.question_count === 1 ? "question" : "questions"} ·{" "}
                      {quiz.topic}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={s.emptyBox}>
                <View style={s.emptyIcon}>
                  <Ionicons name="book-outline" size={20} color={c.primary} />
                </View>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
                  {quizzes === null && !loadError ? "Loading quizzes..." : "No quizzes yet"}
                </Text>
                <Text
                  style={{
                    color: c.muted,
                    fontSize: 13,
                    textAlign: "center",
                    lineHeight: 19,
                  }}
                >
                  Quizzes you generate with AI or create manually will appear here.
                </Text>
              </View>
            )}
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

            {recentSessions && recentSessions.length > 0 ? (
              <View style={{ gap: 10 }}>
                {recentSessions.map((session) => (
                  <Pressable
                    key={session.id}
                    onPress={() =>
                      router.push(`/(teacher)/session/${session.id}` as never)
                    }
                    style={({ pressed }) => ({
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: c.border,
                      backgroundColor: c.surface,
                      gap: 4,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <Text
                      style={{ color: c.text, fontWeight: "700" }}
                      numberOfLines={1}
                    >
                      {session.quiz_title}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                      {capitalize(session.status)} · {session.participant_count}{" "}
                      {session.participant_count === 1 ? "participant" : "participants"}
                      {session.status === "completed" && session.average_score !== null
                        ? ` · Avg ${session.average_score} / ${session.total_questions}`
                        : ""}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
            <View style={s.emptyBox}>
              <View style={s.emptyIcon}>
                <Ionicons name="radio-outline" size={20} color={c.primary} />
              </View>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
                {recentSessions === null && !sessionsError
                  ? "Loading sessions..."
                  : "No live sessions yet"}
              </Text>
              <Text
                style={{
                  color: c.muted,
                  fontSize: 13,
                  textAlign: "center",
                  lineHeight: 19,
                }}
              >
                {sessionsError ||
                  "Recent quiz sessions and participant activity will appear here after you host a session."}
              </Text>
            </View>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
