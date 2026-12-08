// Student classroom details: teacher, batch, the student's own quiz results
// in this classroom, active live quizzes to resume, and "Leave classroom".
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { FadeIn } from "@/components/live/motion";
import ClassroomLiveCard from "@/components/student/ClassroomLiveCard";
import RefreshButton from "@/components/RefreshButton";
import StudentScreen from "@/components/student/StudentScreen";
import {
  AttemptRow,
  C,
  Empty,
  LinkText,
  MiniStat,
  Section,
  formatDate,
  initials,
  pct,
} from "@/components/student/ui";
import { useAuth } from "@/context/auth";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { confirmAction } from "@/lib/confirm";
import { classroomService } from "@/services/classroom.service";
import { sessionService } from "@/services/session.service";
import type { StudentClassroom } from "@/types/classroom.types";
import type { ClassroomLiveSession, MyLiveResult } from "@/types/session.types";

function InfoItem({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexBasis: 200, flexGrow: 1, minWidth: 0 }}>
      <Ionicons name={icon} size={16} color={C.primary} />
      <View style={{ flexShrink: 1 }}>
        <Text style={{ color: C.faint, fontSize: 11, fontWeight: "700" }}>{label.toUpperCase()}</Text>
        <Text style={{ color: C.text, fontWeight: "600" }} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export default function StudentClassroomDetailScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [classroom, setClassroom] = useState<StudentClassroom | null>(null);
  const [results, setResults] = useState<MyLiveResult[] | null>(null);
  const [live, setLive] = useState<ClassroomLiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);

  const fetchClassroom = useCallback(
    () =>
      classroomService
        .getMyClassrooms()
        .then((list) => {
          const found = list.find((c) => c.id === id) ?? null;
          setClassroom(found);
          setError(
            found
              ? ""
              : "You are no longer a member of this classroom. Your teacher may have removed you.",
          );
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load the classroom.");
        })
        .finally(() => setLoading(false)),
    [id],
  );

  const fetchLive = useCallback(
    () =>
      sessionService
        .listMyClassroomLiveSessions()
        .then((list) => setLive(list.filter((s) => s.classroom_id === id)))
        .catch(() => setLive([])),
    [id],
  );

  const fetchAll = useCallback(
    () =>
      Promise.all([
        fetchClassroom(),
        fetchLive(),
        sessionService
          .getMyResults()
          .then(setResults)
          .catch(() => setResults([])),
      ]).then(() => undefined),
    [fetchClassroom, fetchLive],
  );

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // Reflect removal by the teacher and newly started quizzes while open.
  const pollDetail = useCallback(
    () => Promise.all([fetchClassroom(), fetchLive()]).then(() => undefined),
    [fetchClassroom, fetchLive],
  );
  useFocusPolling(pollDetail);

  const mine = useMemo(() => (results ?? []).filter((r) => r.classroom_id === id), [results, id]);
  // Older backend without classroom info: don't claim "no quizzes".
  const classroomDataAvailable = (results ?? []).every((r) => r.classroom_id !== undefined);
  const avg = mine.length ? Math.round(mine.reduce((s, r) => s + pct(r), 0) / mine.length) : null;
  const bestRank = mine.length ? Math.min(...mine.map((r) => r.rank)) : null;

  const goBack = () => router.replace("/(app)/classes" as never);

  const handleLeave = async () => {
    if (leaving || !classroom || !user) return;
    const confirmed = await confirmAction(
      "Leave classroom?",
      `You will leave "${classroom.name}". You can rejoin later with the classroom code.`,
      "Leave",
    );
    if (!confirmed) return;

    setLeaving(true);
    setError("");
    try {
      await classroomService.leaveClassroom(classroom.id, user.id);
      goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave the classroom.");
      setLeaving(false);
    }
  };

  const topBar = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        hitSlop={8}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingVertical: 8,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: pressed ? C.rowPressed : C.row,
          borderWidth: 1,
          borderColor: C.border,
        })}
      >
        <Ionicons name="arrow-back" size={16} color={C.primary} />
        <Text style={{ color: C.primary, fontWeight: "700" }}>My Classrooms</Text>
      </Pressable>
      <RefreshButton onRefresh={fetchAll} />
    </View>
  );

  if (loading) {
    return (
      <StudentScreen>
        {topBar}
        <View style={{ paddingVertical: 60, alignItems: "center" }}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      </StudentScreen>
    );
  }

  if (!classroom) {
    return (
      <StudentScreen>
        {topBar}
        <Section title="Classroom unavailable" icon="alert-circle-outline">
          <Empty
            icon="school-outline"
            title="Can't open this classroom"
            text={error || "This classroom could not be found."}
            action={<LinkText label="Back to My Classrooms" onPress={goBack} />}
          />
        </Section>
      </StudentScreen>
    );
  }

  return (
    <StudentScreen>
      {topBar}

      {/* Hero */}
      <FadeIn triggerKey="hero">
        <LinearGradient
          colors={["#2A1F4A", "#17131F"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 22, borderWidth: 1, borderColor: "#3A2F55", padding: 20, gap: 16 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <LinearGradient
              colors={[C.primary, C.primaryDeep]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ width: 58, height: 58, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
            >
              <Text style={{ color: "#17121F", fontSize: 20, fontWeight: "900" }}>
                {initials(classroom.name, "C")}
              </Text>
            </LinearGradient>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ color: C.text, fontSize: 22, fontWeight: "900" }} numberOfLines={2}>
                {classroom.name}
              </Text>
              {classroom.subject ? (
                <Text style={{ color: C.muted }} numberOfLines={1}>
                  {classroom.subject}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <InfoItem icon="person-outline" label="Teacher" value={classroom.teacher_name} />
            {classroom.batch ? <InfoItem icon="people-outline" label="Batch" value={classroom.batch} /> : null}
            <InfoItem icon="calendar-outline" label="Joined" value={formatDate(classroom.joined_at, true)} />
          </View>

          {classroomDataAvailable && mine.length > 0 ? (
            <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: "#3A2F55", paddingTop: 14 }}>
              <MiniStat label="Quizzes taken" value={String(mine.length)} icon="document-text-outline" tint={C.primary} />
              <MiniStat label="Average" value={avg === null ? "–" : `${avg}%`} icon="analytics-outline" tint={C.success} />
              <MiniStat label="Best rank" value={bestRank === null ? "–" : `#${bestRank}`} icon="medal-outline" tint={C.warning} />
            </View>
          ) : null}
        </LinearGradient>
      </FadeIn>

      {/* Live now in this classroom */}
      {live.map((s) => (
        <FadeIn key={s.session_id} triggerKey={s.session_id}>
          <ClassroomLiveCard session={s} showClassroom={false} />
        </FadeIn>
      ))}

      {/* Results in this classroom */}
      <FadeIn triggerKey="results" delay={80}>
        <Section title="Your quizzes in this classroom" icon="time-outline">
          {results === null ? (
            <ActivityIndicator color={C.primary} />
          ) : !classroomDataAvailable ? (
            <Empty
              icon="bar-chart-outline"
              title="See your results in the Results tab"
              text="Your completed quizzes, scores and answer reviews are listed there."
              action={<LinkText label="Open Results" onPress={() => router.push("/(app)/attempts" as never)} />}
            />
          ) : mine.length === 0 ? (
            <Empty
              icon="radio-outline"
              title="No quizzes taken here yet"
              text={`When ${classroom.teacher_name} starts a live quiz for this classroom, it appears here and on Home with a Join button.`}
            />
          ) : (
            <View style={{ gap: 8 }}>
              {mine.map((r) => (
                <AttemptRow key={r.session_id} r={r} onPress={() => router.push(`/live/${r.session_id}` as never)} />
              ))}
            </View>
          )}
        </Section>
      </FadeIn>

      {error ? <Text style={{ color: C.danger }}>{error}</Text> : null}

      <Pressable
        onPress={() => void handleLeave()}
        disabled={leaving}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          minHeight: 48,
          borderRadius: 13,
          borderWidth: 1,
          borderColor: "#5A2A2A",
          backgroundColor: "#2A1515",
          opacity: leaving ? 0.6 : pressed ? 0.85 : 1,
        })}
      >
        {leaving ? (
          <ActivityIndicator color={C.danger} />
        ) : (
          <Ionicons name="exit-outline" size={18} color={C.danger} />
        )}
        <Text style={{ color: C.danger, fontWeight: "800" }}>Leave Classroom</Text>
      </Pressable>
    </StudentScreen>
  );
}
