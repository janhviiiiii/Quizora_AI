// Student dashboard: greeting, join a live quiz, resume an active one,
// performance summary, score trend, recent attempts and classrooms.
// All figures come from the student's own records (RLS + definer RPCs).
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from "react-native";

import BarChart from "@/components/analytics/BarChart";
import JoinClassroomCard from "@/components/classroom/JoinClassroomCard";
import { FadeIn, ProgressBar, PulseDot } from "@/components/live/motion";
import RefreshButton from "@/components/RefreshButton";
import RoomCodeInput from "@/components/student/RoomCodeInput";
import StudentScreen from "@/components/student/StudentScreen";
import { useAuth } from "@/context/auth";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { classroomService } from "@/services/classroom.service";
import { normalizeRoomCode, sessionService, validateRoomCode } from "@/services/session.service";
import type { StudentClassroom } from "@/types/classroom.types";
import type { ActiveParticipation, MyLiveResult } from "@/types/session.types";

const C = {
  card: "#151418",
  border: "#26232E",
  text: "#FFFFFF",
  muted: "#A9A6B3",
  faint: "#7D7988",
  primary: "#B69AFF",
  primaryDeep: "#8B6CF0",
  success: "#4ADE80",
  warning: "#FBBF24",
  danger: "#F87171",
};
const MEDALS = ["#F5C451", "#C9CED6", "#D08B5B"];

const pct = (r: MyLiveResult) => (r.total_questions > 0 ? (r.score / r.total_questions) * 100 : 0);
const band = (p: number) => (p >= 75 ? C.success : p >= 50 ? C.warning : C.danger);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "S";
  return (parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Encouragement derived only from the student's real average.
function insight(avg: number | null, taken: number) {
  if (avg === null || taken === 0) return "Join your first live quiz to start tracking your progress.";
  if (avg >= 80) return `Excellent work: you're averaging ${avg}% across ${taken} ${taken === 1 ? "quiz" : "quizzes"}.`;
  if (avg >= 50) return `Good progress: averaging ${avg}%. Review your answers to push higher.`;
  return `You're averaging ${avg}%. Reviewing missed questions is the fastest way to improve.`;
}

function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// ---------------------------------------------------------------------------

function Section({
  title,
  icon,
  right,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        backgroundColor: C.card,
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: 20,
        padding: 18,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            backgroundColor: "#241D36",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name={icon} size={16} color={C.primary} />
        </View>
        <Text style={{ flex: 1, color: C.text, fontSize: 16, fontWeight: "800" }}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={10}>
      <Text style={{ color: C.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function Empty({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  return (
    <View style={{ alignItems: "center", gap: 6, paddingVertical: 12 }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: "#1E1A28",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={22} color={C.primary} />
      </View>
      <Text style={{ color: C.text, fontWeight: "700" }}>{title}</Text>
      <Text style={{ color: C.muted, fontSize: 13, textAlign: "center", lineHeight: 19 }}>{text}</Text>
    </View>
  );
}

function MiniStat({ label, value, icon, tint }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap; tint: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 4, paddingVertical: 4 }}>
      <Ionicons name={icon} size={18} color={tint} />
      <Text
        style={{ color: C.text, fontSize: 20, fontWeight: "900", fontVariant: ["tabular-nums"] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={{ color: C.faint, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

function AttemptRow({ r, onPress }: { r: MyLiveResult; onPress: () => void }) {
  const p = Math.round(pct(r));
  const medal = r.rank <= 3 ? MEDALS[r.rank - 1] : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${r.quiz_title}, ${p} percent, rank ${r.rank} of ${r.participant_count}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 14,
        backgroundColor: pressed ? "#1E1A28" : "#1A1820",
      })}
    >
      <View
        style={{
          width: 54,
          height: 54,
          borderRadius: 14,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: `${band(p)}1F`,
          borderWidth: 1,
          borderColor: `${band(p)}55`,
        }}
      >
        <Text style={{ color: band(p), fontSize: 16, fontWeight: "900", fontVariant: ["tabular-nums"] }}>{p}%</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={2}>
          {r.quiz_title}
        </Text>
        <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>
          {r.score}/{r.total_questions} correct{r.ended_at ? ` · ${formatDate(r.ended_at)}` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "center", gap: 2 }}>
        <Ionicons name={medal ? "medal" : "podium-outline"} size={18} color={medal ?? C.faint} />
        <Text style={{ color: medal ?? C.muted, fontSize: 12, fontWeight: "800" }}>
          #{r.rank}
          <Text style={{ color: C.faint, fontWeight: "600" }}>/{r.participant_count}</Text>
        </Text>
      </View>
    </Pressable>
  );
}

function ClassroomRow({ room, onPress }: { room: StudentClassroom; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open classroom ${room.name}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 14,
        backgroundColor: pressed ? "#1E1A28" : "#1A1820",
      })}
    >
      <LinearGradient
        colors={["#3B2F63", "#241D36"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#E4D9FF", fontWeight: "900" }}>{initials(room.name)}</Text>
      </LinearGradient>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
          {room.name}
        </Text>
        <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>
          {[room.subject, room.batch].filter(Boolean).join(" · ") || "Classroom"} · {room.teacher_name}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.faint} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------

export default function StudentHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const fullName = user?.fullname?.trim() || "Student";
  const firstName = fullName.split(/\s+/)[0];

  const [classrooms, setClassrooms] = useState<StudentClassroom[] | null>(null);
  const [classError, setClassError] = useState("");
  const [results, setResults] = useState<MyLiveResult[] | null>(null);
  const [resultsError, setResultsError] = useState("");
  const [activeSessions, setActiveSessions] = useState<ActiveParticipation[]>([]);

  const [roomCode, setRoomCode] = useState("");
  const [roomMessage, setRoomMessage] = useState("");
  const [joining, setJoining] = useState(false);
  const joiningRef = useRef(false);

  const fetchClassrooms = useCallback(
    () =>
      classroomService
        .getMyClassrooms()
        .then((list) => {
          setClassrooms(list);
          setClassError("");
        })
        .catch((err) => setClassError(err instanceof Error ? err.message : "Unable to load classrooms.")),
    [],
  );

  const fetchLive = useCallback(
    () =>
      Promise.all([
        sessionService
          .listMyActiveSessions()
          .then(setActiveSessions)
          .catch(() => setActiveSessions([])),
        sessionService
          .getMyResults()
          .then((list) => {
            setResults(list);
            setResultsError("");
          })
          .catch((err) => setResultsError(err instanceof Error ? err.message : "Unable to load your results.")),
      ]),
    [],
  );

  const fetchAll = useCallback(() => Promise.all([fetchClassrooms(), fetchLive()]), [fetchClassrooms, fetchLive]);

  useFocusEffect(
    useCallback(() => {
      void fetchAll();
    }, [fetchAll]),
  );
  // Pick up new sessions / teacher changes while this screen is open.
  useFocusPolling(fetchAll);

  const handleJoin = async () => {
    const validation = validateRoomCode(roomCode);
    if (validation) {
      setRoomMessage(validation);
      return;
    }
    if (joiningRef.current) return;
    joiningRef.current = true;
    setJoining(true);
    setRoomMessage("");
    try {
      const sessionId = await sessionService.joinSession(normalizeRoomCode(roomCode));
      setRoomCode("");
      router.push(`/live/${sessionId}` as never);
    } catch (err) {
      setRoomMessage(err instanceof Error ? err.message : "Unable to join the quiz.");
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  // ----- Figures (completed attempts only) -----
  const list = results ?? [];
  const percents = list.map(pct);
  const avg = percents.length ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length) : null;
  const best = percents.length ? Math.round(Math.max(...percents)) : null;
  const bestRank = list.length ? Math.min(...list.map((r) => r.rank)) : null;
  const podiums = list.filter((r) => r.rank <= 3).length;
  const resultsLoading = results === null && !resultsError;
  const trend = list.slice(0, 8).reverse(); // oldest -> newest
  const canJoin = roomCode.length === 6 && !joining;
  const row = { flexDirection: wide ? ("row" as const) : ("column" as const), gap: 16 };

  return (
    <StudentScreen>
      {/* ---------- Hero ---------- */}
      <FadeIn triggerKey="hero">
        <LinearGradient
          colors={["#2B1F4A", "#1A1428", "#121016"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 24, borderWidth: 1, borderColor: "#3A2F55", overflow: "hidden" }}
        >
          {/* soft decorative glows */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 220,
              height: 220,
              borderRadius: 110,
              backgroundColor: "#B69AFF",
              opacity: 0.12,
              top: -90,
              right: -60,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 140,
              height: 140,
              borderRadius: 70,
              backgroundColor: "#60A5FA",
              opacity: 0.07,
              bottom: -60,
              left: -40,
            }}
          />

          <View style={{ padding: wide ? 28 : 20, gap: 18, flexDirection: wide ? "row" : "column" }}>
            <View style={{ flex: 1, gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <LinearGradient
                  colors={["#C9B5FF", "#8B6CF0"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: "#17121F", fontSize: 17, fontWeight: "900" }}>{initials(fullName)}</Text>
                </LinearGradient>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: C.muted, fontSize: 13 }}>{greeting()}</Text>
                  <Text style={{ color: C.text, fontSize: wide ? 26 : 22, fontWeight: "900" }} numberOfLines={1}>
                    {firstName} 👋
                  </Text>
                </View>
              </View>
              <Text style={{ color: "#CFC8E3", fontSize: 14, lineHeight: 21 }}>
                {resultsLoading ? "Loading your progress…" : insight(avg, list.length)}
              </Text>
            </View>

            {/* Join live quiz */}
            <View
              style={{
                width: wide ? 360 : "100%",
                gap: 10,
                padding: 16,
                borderRadius: 18,
                backgroundColor: "rgba(10,8,16,0.55)",
                borderWidth: 1,
                borderColor: "#2E2840",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="flash" size={16} color={C.primary} />
                <Text style={{ color: C.text, fontWeight: "800", fontSize: 15 }}>Join a live quiz</Text>
              </View>
              <RoomCodeInput
                value={roomCode}
                onChange={(v) => {
                  setRoomCode(v);
                  setRoomMessage("");
                }}
                onSubmit={() => void handleJoin()}
                error={!!roomMessage}
                disabled={joining}
              />
              <Pressable
                onPress={() => void handleJoin()}
                disabled={!canJoin}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canJoin }}
                style={({ pressed }) => ({ opacity: !canJoin ? 0.45 : pressed ? 0.85 : 1 })}
              >
                <LinearGradient
                  colors={["#C9B5FF", "#9B7CF5"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    minHeight: 48,
                    borderRadius: 14,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  {joining ? (
                    <ActivityIndicator size="small" color="#17121F" />
                  ) : (
                    <Ionicons name="play" size={16} color="#17121F" />
                  )}
                  <Text style={{ color: "#17121F", fontWeight: "900", fontSize: 15 }}>
                    {joining ? "Joining…" : "Join Quiz"}
                  </Text>
                </LinearGradient>
              </Pressable>
              <Text style={{ color: roomMessage ? C.danger : C.faint, fontSize: 12, textAlign: "center" }}>
                {roomMessage || "Enter the 6-digit code shared by your teacher"}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </FadeIn>

      {/* ---------- Resume a joined quiz ---------- */}
      {activeSessions.map((s) => {
        const live = s.status === "active";
        return (
          <FadeIn key={s.id} triggerKey={s.id}>
            <Pressable
              onPress={() => router.push(`/live/${s.id}` as never)}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 16,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: live ? "#2F5A3F" : "#3A2F55",
                backgroundColor: live ? "#11241A" : "#1A1626",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <PulseDot color={live ? C.success : C.warning} size={10} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.text, fontWeight: "800" }} numberOfLines={1}>
                  {s.quiz_title}
                </Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>
                  {live ? "In progress · your answers are saved" : "Joined · waiting for your teacher to start"}
                </Text>
              </View>
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: live ? C.success : "#2A203B",
                }}
              >
                <Text style={{ color: live ? "#0B1F12" : C.primary, fontWeight: "900", fontSize: 13 }}>
                  {live ? "Continue" : "Open"}
                </Text>
              </View>
            </Pressable>
          </FadeIn>
        );
      })}

      {/* ---------- Performance ---------- */}
      <FadeIn triggerKey={resultsLoading ? "perf-loading" : "perf"} delay={80}>
        <Section title="Your performance" icon="sparkles-outline">
          {resultsLoading ? (
            <ActivityIndicator color={C.primary} style={{ paddingVertical: 20 }} />
          ) : resultsError ? (
            <Text style={{ color: C.danger, fontSize: 13 }}>{resultsError}</Text>
          ) : (
            <View style={{ gap: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.faint, fontSize: 12, fontWeight: "700", letterSpacing: 1 }}>
                    AVERAGE SCORE
                  </Text>
                  <Text
                    style={{
                      color: avg === null ? C.faint : C.text,
                      fontSize: 44,
                      fontWeight: "900",
                      fontVariant: ["tabular-nums"],
                      lineHeight: 50,
                    }}
                  >
                    {avg === null ? "–" : `${avg}%`}
                  </Text>
                </View>
                {avg !== null ? (
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: `${band(avg)}1F`,
                      marginBottom: 8,
                    }}
                  >
                    <Text style={{ color: band(avg), fontSize: 12, fontWeight: "800" }}>
                      {avg >= 75 ? "Excellent" : avg >= 50 ? "On track" : "Needs practice"}
                    </Text>
                  </View>
                ) : null}
              </View>
              <ProgressBar value={(avg ?? 0) / 100} color={avg === null ? "#2A2A2A" : band(avg)} height={8} />

              <View
                style={{
                  flexDirection: "row",
                  borderRadius: 16,
                  backgroundColor: "#1A1820",
                  paddingVertical: 12,
                  paddingHorizontal: 6,
                }}
              >
                <MiniStat label="Quizzes taken" value={String(list.length)} icon="document-text-outline" tint={C.primary} />
                <View style={{ width: 1, backgroundColor: C.border, marginVertical: 6 }} />
                <MiniStat label="Best score" value={best === null ? "–" : `${best}%`} icon="trophy-outline" tint={C.warning} />
                <View style={{ width: 1, backgroundColor: C.border, marginVertical: 6 }} />
                <MiniStat
                  label={bestRank !== null ? `Top-3 · best #${bestRank}` : "Top-3 finishes"}
                  value={list.length ? String(podiums) : "–"}
                  icon="podium-outline"
                  tint="#2DD4BF"
                />
              </View>
            </View>
          )}
        </Section>
      </FadeIn>

      {/* ---------- Trend + recent ---------- */}
      <FadeIn triggerKey="trend" delay={140}>
        <View style={row}>
          <Section title="Score trend" icon="trending-up-outline">
            {resultsError ? (
              <Text style={{ color: C.danger, fontSize: 13 }}>{resultsError}</Text>
            ) : (
              <BarChart
                data={trend.map((r, i) => ({
                  key: r.session_id,
                  label: `Q${i + 1}`,
                  value: Math.round(pct(r)),
                  detail: `${r.quiz_title} · ${r.score}/${r.total_questions} (${Math.round(pct(r))}%) · rank #${r.rank} of ${r.participant_count}`,
                }))}
                max={100}
                height={140}
                emptyHint="Your scores will appear here after your first quiz."
                defaultDetail="Last quizzes, oldest to newest · tap a bar"
              />
            )}
          </Section>

          <Section
            title="Recent attempts"
            icon="time-outline"
            right={list.length > 0 ? <LinkText label="View all" onPress={() => router.push("/(app)/attempts" as never)} /> : null}
          >
            {resultsLoading ? (
              <ActivityIndicator color={C.primary} />
            ) : list.length > 0 ? (
              <View style={{ gap: 8 }}>
                {list.slice(0, 3).map((r) => (
                  <AttemptRow key={r.session_id} r={r} onPress={() => router.push(`/live/${r.session_id}` as never)} />
                ))}
              </View>
            ) : (
              <Empty
                icon="document-text-outline"
                title="No attempts yet"
                text="Join a live quiz with a room code to see your results here."
              />
            )}
          </Section>
        </View>
      </FadeIn>

      {/* ---------- Classrooms ---------- */}
      <FadeIn triggerKey="classes" delay={200}>
        <View style={row}>
          <Section
            title={`My classrooms${classrooms?.length ? ` · ${classrooms.length}` : ""}`}
            icon="school-outline"
            right={
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                {classrooms && classrooms.length > 3 ? (
                  <LinkText label="View all" onPress={() => router.push("/(app)/classes" as never)} />
                ) : null}
                <RefreshButton onRefresh={fetchClassrooms} />
              </View>
            }
          >
            {classrooms === null && !classError ? (
              <ActivityIndicator color={C.primary} />
            ) : classError ? (
              <Text style={{ color: C.danger, fontSize: 13 }}>{classError}</Text>
            ) : classrooms && classrooms.length > 0 ? (
              <View style={{ gap: 8 }}>
                {classrooms.slice(0, 3).map((room) => (
                  <ClassroomRow
                    key={room.id}
                    room={room}
                    onPress={() => router.push(`/(app)/classes/${room.id}` as never)}
                  />
                ))}
              </View>
            ) : (
              <Empty
                icon="school-outline"
                title="No classrooms yet"
                text="Ask your teacher for a classroom code and join below."
              />
            )}
          </Section>

          <View style={{ flex: 1, minWidth: 0 }}>
            <JoinClassroomCard onJoined={fetchClassrooms} />
          </View>
        </View>
      </FadeIn>
    </StudentScreen>
  );
}
