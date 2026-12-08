// Teacher dashboard. Every number comes from the database and is scoped to the
// signed-in teacher by RLS. Data reloads whenever the screen regains focus, so
// creating, editing or deleting records elsewhere is reflected on return.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";

import { PulseDot } from "@/components/live/motion";
import StatTile from "@/components/teacher/StatTile";
import { useAuth } from "@/context/auth";
import { capitalize } from "@/features/quiz/quiz.validation";
import { createTeacherStyles } from "@/features/teacher/teacher.styles";
import { usePalette } from "@/lib/colors";
import { classroomService } from "@/services/classroom.service";
import { quizService } from "@/services/quiz.service";
import { sessionService } from "@/services/session.service";
import type { ClassroomSummary } from "@/types/classroom.types";
import type { QuizSummary } from "@/types/quiz.types";
import type { SessionSummary } from "@/types/session.types";

// A section's data: undefined = loading, otherwise value or error.
type Load<T> = { data?: T; error?: string };

const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

const STATUS_STYLE: Record<SessionSummary["status"], { label: string; color: string; bg: string }> = {
  waiting: { label: "Waiting", color: "#FBBF24", bg: "#2E2610" },
  active: { label: "Live", color: "#4ADE80", bg: "#14291D" },
  completed: { label: "Completed", color: "#B69AFF", bg: "#2A203B" },
  cancelled: { label: "Cancelled", color: "#AAAAAA", bg: "#252525" },
};

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function TeacherDashboardScreen() {
  const c = usePalette();
  const s = useMemo(() => createTeacherStyles(c), [c]);
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();

  const [quizzes, setQuizzes] = useState<Load<QuizSummary[]>>({});
  const [classrooms, setClassrooms] = useState<Load<ClassroomSummary[]>>({});
  const [students, setStudents] = useState<Load<number>>({});
  const [counts, setCounts] = useState<Load<{ live: number; completed: number }>>({});
  const [recent, setRecent] = useState<Load<SessionSummary[]>>({});
  const [live, setLive] = useState<Load<SessionSummary[]>>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const run = <T,>(
        promise: Promise<T>,
        set: (v: Load<T>) => void,
        fallback: string,
      ) =>
        promise
          .then((data) => active && set({ data }))
          .catch((e) => active && set({ error: errText(e, fallback) }));

      void run(quizService.listQuizzes(), setQuizzes, "Unable to load quizzes.");
      void run(classroomService.listClassrooms(), setClassrooms, "Unable to load classrooms.");
      void run(classroomService.countUniqueStudents(), setStudents, "Unable to load students.");
      void run(sessionService.countSessions(), setCounts, "Unable to load live sessions.");
      void run(sessionService.listSessions(4), setRecent, "Unable to load live sessions.");
      void run(sessionService.listSessions(5, ["waiting", "active"]), setLive, "Unable to load live sessions.");
      return () => {
        active = false;
      };
    }, []),
  );

  const isDesktop = width >= 1100;
  const isTablet = width >= 680 && width < 1100;
  const teacherName = user?.fullname?.trim() || "Teacher";
  // Flex bases (not fixed widths) so rows never overflow with the 12px gap:
  // stats 3 columns on desktop, 2 elsewhere; actions 4 / 2 / 1 columns.
  const statBasis = isDesktop ? "30%" : "45%";
  const actionBasis = isDesktop ? "22%" : isTablet ? "45%" : "100%";

  const loading = (l: Load<unknown>) => l.data === undefined && !l.error;
  const value = (l: Load<unknown>, v: number | undefined) => (l.error ? "–" : v);

  const stats = [
    {
      label: "Total Quizzes",
      icon: "book-outline" as const,
      tint: "#B69AFF",
      l: quizzes,
      v: quizzes.data?.length,
    },
    {
      label: "Total Questions",
      icon: "help-circle-outline" as const,
      tint: "#60A5FA",
      l: quizzes,
      v: quizzes.data?.reduce((sum, q) => sum + q.question_count, 0),
    },
    {
      label: "Classrooms",
      icon: "easel-outline" as const,
      tint: "#2DD4BF",
      l: classrooms,
      v: classrooms.data?.length,
    },
    {
      label: "Enrolled Students",
      icon: "people-outline" as const,
      tint: "#F472B6",
      l: students,
      v: students.data,
    },
    {
      label: "Active Sessions",
      icon: "radio-outline" as const,
      tint: "#4ADE80",
      l: counts,
      v: counts.data?.live,
    },
    {
      label: "Completed Sessions",
      icon: "checkmark-done-outline" as const,
      tint: "#FBBF24",
      l: counts,
      v: counts.data?.completed,
    },
  ];

  const actions = [
    { label: "Generate AI Quiz", icon: "sparkles-outline" as const, href: "/(teacher)/generate", primary: true },
    { label: "Create Quiz Manually", icon: "create-outline" as const, href: "/(teacher)/quiz/new" },
    { label: "Host Live Quiz", icon: "radio-outline" as const, href: "/(teacher)/sessions" },
    { label: "Create Classroom", icon: "add-circle-outline" as const, href: "/(teacher)/students?create=1" },
  ];

  const liveNow = live.data ?? [];
  const errors = [...new Set([quizzes, classrooms, students, counts].map((l) => l.error).filter(Boolean))];

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: isDesktop ? 32 : 16, paddingVertical: 24, paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.pageWrap}>
        {/* Welcome */}
        <View
          style={[
            s.welcomeCard,
            isTablet || isDesktop
              ? { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }
              : null,
          ]}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: c.primary, fontWeight: "900", fontSize: 12, letterSpacing: 1.5 }}>
              QUIZORA AI · TEACHER
            </Text>
            <Text style={{ color: c.text, fontSize: isDesktop ? 28 : 23, fontWeight: "900" }}>
              Welcome back, {teacherName}!
            </Text>
            <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>
              Manage quizzes, classrooms and student assessments.
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/(teacher)/results" as never)}
            style={s.secondaryBtn}
            accessibilityRole="button"
          >
            <Ionicons name="bar-chart-outline" size={18} color={c.primary} />
            <Text style={{ color: c.text, fontWeight: "700" }}>View Analytics</Text>
          </Pressable>
        </View>

        {/* Live-now banner (only while a session is waiting or running) */}
        {liveNow.length > 0 ? (
          <Pressable
            onPress={() => router.push(`/(teacher)/session/${liveNow[0].id}` as never)}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: "#2F5A3F",
              backgroundColor: c.successBg,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <PulseDot color={c.success} size={10} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: c.text, fontWeight: "800" }} numberOfLines={1}>
                {liveNow[0].status === "active" ? "Live now" : "Waiting in lobby"} · {liveNow[0].quiz_title}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                Room {liveNow[0].room_code} · {liveNow[0].participant_count}{" "}
                {liveNow[0].participant_count === 1 ? "student" : "students"} joined
                {liveNow.length > 1 ? ` · +${liveNow.length - 1} more` : ""}
              </Text>
            </View>
            <Text style={{ color: c.success, fontWeight: "800" }}>Open</Text>
            <Ionicons name="chevron-forward" size={16} color={c.success} />
          </Pressable>
        ) : null}

        {/* Statistics */}
        <View style={s.grid}>
          {stats.map((st) => (
            <StatTile
              key={st.label}
              label={st.label}
              value={value(st.l, st.v)}
              icon={st.icon}
              tint={st.tint}
              loading={loading(st.l)}
              basis={statBasis}
            />
          ))}
        </View>
        {errors.length ? (
          <Text style={{ color: c.danger, fontSize: 13 }}>{errors.join(" ")}</Text>
        ) : null}

        {/* Quick Actions */}
        <View style={{ gap: 12 }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "800" }}>Quick Actions</Text>
          <View style={s.grid}>
            {actions.map((a) => (
              <Pressable
                key={a.label}
                onPress={() => router.push(a.href as never)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  a.primary ? s.primaryBtn : s.secondaryBtn,
                  { flexGrow: 1, flexBasis: actionBasis, minWidth: 0, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Ionicons name={a.icon} size={18} color={a.primary ? "#17121F" : c.primary} />
                <Text
                  style={{
                    color: a.primary ? "#17121F" : c.text,
                    fontWeight: a.primary ? "800" : "700",
                    flexShrink: 1,
                    textAlign: "center",
                  }}
                >
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Sections */}
        <View style={{ flexDirection: isDesktop ? "row" : "column", gap: 18 }}>
          <Section
            title="Recent Quizzes"
            onViewAll={() => router.push("/(teacher)/quizzes" as never)}
            load={quizzes}
            empty={{ icon: "book-outline", title: "No quizzes yet", text: "Quizzes you generate with AI or create manually will appear here." }}
            s={s}
            fill={isDesktop}
          >
            {quizzes.data?.slice(0, 3).map((quiz) => (
              <Row key={quiz.id} onPress={() => router.push(`/(teacher)/quiz/${quiz.id}` as never)}>
                <Text style={{ color: c.text, fontWeight: "700" }} numberOfLines={2}>
                  {quiz.title}
                </Text>
                <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                  {quiz.question_count} {quiz.question_count === 1 ? "question" : "questions"} ·{" "}
                  {capitalize(quiz.difficulty)} · {quiz.topic}
                </Text>
              </Row>
            ))}
          </Section>

          <Section
            title="Recent Live Sessions"
            onViewAll={() => router.push("/(teacher)/sessions" as never)}
            load={recent}
            empty={{ icon: "radio-outline", title: "No live sessions yet", text: "Sessions you host will appear here with participants and status." }}
            s={s}
            fill={isDesktop}
          >
            {recent.data?.map((session) => {
              const st = STATUS_STYLE[session.status];
              return (
                <Row key={session.id} onPress={() => router.push(`/(teacher)/session/${session.id}` as never)}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                    <Text style={{ flex: 1, color: c.text, fontWeight: "700" }} numberOfLines={2}>
                      {session.quiz_title}
                    </Text>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: st.bg }}>
                      <Text style={{ color: st.color, fontSize: 11, fontWeight: "800" }}>{st.label}</Text>
                    </View>
                  </View>
                  <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                    {session.mode === "classroom" ? (session.classroom_name ?? "Classroom") : "Open session"} ·{" "}
                    {session.participant_count} {session.participant_count === 1 ? "participant" : "participants"} ·{" "}
                    {formatDate(session.ended_at ?? session.created_at)}
                  </Text>
                </Row>
              );
            })}
          </Section>

          <Section
            title="Classroom Overview"
            onViewAll={() => router.push("/(teacher)/students" as never)}
            load={classrooms}
            empty={{ icon: "easel-outline", title: "No classrooms yet", text: "Create a classroom and share its code so students can enrol." }}
            s={s}
            fill={isDesktop}
          >
            {classrooms.data?.slice(0, 4).map((room) => (
              <Row key={room.id} onPress={() => router.push(`/(teacher)/classroom/${room.id}` as never)}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, color: c.text, fontWeight: "700" }} numberOfLines={2}>
                    {room.name}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Ionicons name="people-outline" size={14} color={c.primary} />
                    <Text style={{ color: c.text, fontWeight: "800", fontVariant: ["tabular-nums"] }}>
                      {room.student_count}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
                  {[room.subject, room.batch].filter(Boolean).join(" · ") || "No subject"} · Code {room.join_code}
                </Text>
              </Row>
            ))}
          </Section>
        </View>
      </View>
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------

function Row({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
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
      {children}
    </Pressable>
  );
}

function Section<T>({
  title,
  onViewAll,
  load,
  empty,
  s,
  fill,
  children,
}: {
  title: string;
  onViewAll: () => void;
  load: Load<T[]>;
  empty: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string };
  s: ReturnType<typeof createTeacherStyles>;
  /** Share the row width equally with the other sections (desktop). */
  fill: boolean;
  children: ReactNode;
}) {
  const c = usePalette();
  const isLoading = load.data === undefined && !load.error;
  const isEmpty = !isLoading && (load.error || (load.data?.length ?? 0) === 0);

  return (
    <View style={[s.sectionCard, fill && { flex: 1 }]}>
      <View style={s.sectionHeader}>
        <Text style={{ color: c.text, fontSize: 17, fontWeight: "800", flexShrink: 1 }}>{title}</Text>
        <Pressable onPress={onViewAll} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.primary, fontWeight: "700", fontSize: 13 }}>View all</Text>
        </Pressable>
      </View>
      {isLoading || isEmpty ? (
        <View style={s.emptyBox}>
          <View style={s.emptyIcon}>
            <Ionicons name={empty.icon} size={20} color={c.primary} />
          </View>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
            {isLoading ? "Loading..." : load.error ? "Unable to load" : empty.title}
          </Text>
          {!isLoading ? (
            <Text style={{ color: c.muted, fontSize: 13, textAlign: "center", lineHeight: 19 }}>
              {load.error || empty.text}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>{children}</View>
      )}
    </View>
  );
}
