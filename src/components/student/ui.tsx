// Shared visual building blocks for the student screens (Home, Results,
// Classrooms): palette, section cards, stats, attempt and classroom rows.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import type { StudentClassroom } from "@/types/classroom.types";
import type { MyLiveResult } from "@/types/session.types";

export const C = {
  card: "#151418",
  row: "#1A1820",
  rowPressed: "#1E1A28",
  border: "#26232E",
  text: "#FFFFFF",
  muted: "#A9A6B3",
  faint: "#7D7988",
  primary: "#B69AFF",
  primaryDeep: "#8B6CF0",
  primarySoft: "#241D36",
  success: "#4ADE80",
  warning: "#FBBF24",
  danger: "#F87171",
};
export const MEDALS = ["#F5C451", "#C9CED6", "#D08B5B"];

export const pct = (r: MyLiveResult) =>
  r.total_questions > 0 ? (r.score / r.total_questions) * 100 : 0;
export const band = (p: number) => (p >= 75 ? C.success : p >= 50 ? C.warning : C.danger);
export const bandLabel = (p: number) =>
  p >= 90 ? "Outstanding" : p >= 75 ? "Strong" : p >= 50 ? "Developing" : "Needs practice";

export function initials(name: string, fallback = "S") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  return (parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDate(value: string | null | undefined, withYear = false) {
  if (!value) return "";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

// ---------------------------------------------------------------------------

export function PageHeader({
  icon,
  title,
  subtitle,
  right,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  right?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <LinearGradient
        colors={[C.primary, C.primaryDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" }}
      >
        <Ionicons name={icon} size={22} color="#17121F" />
      </LinearGradient>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.text, fontSize: 24, fontWeight: "900" }} numberOfLines={1}>
          {title}
        </Text>
        <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {right}
    </View>
  );
}

export function Section({
  title,
  icon,
  right,
  fill,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  right?: ReactNode;
  /** Share a row's width equally (side-by-side layouts). Stacked cards keep
   *  their natural height: flex in a scrolling column squashes them on Android. */
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        ...(fill ? { flex: 1, minWidth: 0 } : null),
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
            backgroundColor: C.primarySoft,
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

export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={10}>
      <Text style={{ color: C.primary, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  action?: ReactNode;
}) {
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
      <Text style={{ color: C.text, fontWeight: "700", textAlign: "center" }}>{title}</Text>
      <Text style={{ color: C.muted, fontSize: 13, textAlign: "center", lineHeight: 19 }}>{text}</Text>
      {action}
    </View>
  );
}

export function MiniStat({
  label,
  value,
  icon,
  tint,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}) {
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

// Small pill, e.g. difficulty or classroom.
export function Tag({ label, color = C.muted }: { label: string; color?: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: `${color}1A`,
        borderWidth: 1,
        borderColor: `${color}40`,
        maxWidth: "100%",
      }}
    >
      <Text style={{ color, fontSize: 11, fontWeight: "700" }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const DIFFICULTY_COLOR: Record<string, string> = {
  easy: C.success,
  medium: C.warning,
  hard: C.danger,
};

export function AttemptRow({
  r,
  onPress,
  onShare,
  showContext = false,
}: {
  r: MyLiveResult;
  onPress: () => void;
  onShare?: () => void;
  // Show topic / difficulty / classroom tags (Results screen).
  showContext?: boolean;
}) {
  const p = Math.round(pct(r));
  const medal = r.rank <= 3 ? MEDALS[r.rank - 1] : null;
  const tags = showContext
    ? [
        r.difficulty
          ? { label: r.difficulty[0].toUpperCase() + r.difficulty.slice(1), color: DIFFICULTY_COLOR[r.difficulty] }
          : null,
        r.classroom_name ? { label: r.classroom_name, color: C.primary } : null,
      ].filter((t): t is { label: string; color: string } => t !== null)
    : [];

  // The share button is a sibling of the row's pressable area, not a child:
  // a button inside a button is invalid HTML on web.
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 14,
        backgroundColor: C.row,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${r.quiz_title}, ${p} percent, rank ${r.rank} of ${r.participant_count}. Open answer review.`}
        style={({ pressed }) => ({
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 12,
          paddingRight: onShare ? 6 : 12,
          backgroundColor: pressed ? C.rowPressed : "transparent",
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
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={2}>
            {r.quiz_title}
          </Text>
          <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>
            {r.score}/{r.total_questions} correct
            {r.ended_at ? ` · ${formatDate(r.ended_at)}` : ""}
            {showContext && r.topic && r.topic !== r.quiz_title ? ` · ${r.topic}` : ""}
          </Text>
          {tags.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {tags.map((t) => (
                <Tag key={t.label} label={t.label} color={t.color} />
              ))}
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: "center", gap: 2 }}>
          <Ionicons name={medal ? "medal" : "podium-outline"} size={18} color={medal ?? C.faint} />
          <Text style={{ color: medal ?? C.muted, fontSize: 12, fontWeight: "800" }}>
            #{r.rank}
            <Text style={{ color: C.faint, fontWeight: "600" }}>/{r.participant_count}</Text>
          </Text>
        </View>
      </Pressable>
      {onShare ? (
        <Pressable
          onPress={onShare}
          accessibilityRole="button"
          accessibilityLabel={`Share your result for ${r.quiz_title}`}
          hitSlop={6}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            marginRight: 8,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? C.primarySoft : "transparent",
          })}
        >
          <Ionicons name="share-social-outline" size={18} color={C.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ClassroomRow({
  room,
  onPress,
  stats,
}: {
  room: StudentClassroom;
  onPress: () => void;
  // Optional summary from the student's own results in this classroom.
  stats?: { taken: number; avg: number | null };
}) {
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
        backgroundColor: pressed ? C.rowPressed : C.row,
      })}
    >
      <LinearGradient
        colors={["#3B2F63", C.primarySoft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#E4D9FF", fontWeight: "900" }}>{initials(room.name, "C")}</Text>
      </LinearGradient>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: C.text, fontWeight: "700" }} numberOfLines={1}>
          {room.name}
        </Text>
        <Text style={{ color: C.faint, fontSize: 12 }} numberOfLines={1}>
          {[room.subject, room.batch].filter(Boolean).join(" · ") || "Classroom"} · {room.teacher_name}
        </Text>
        {stats ? (
          <Text style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
            {stats.taken === 0
              ? "No quizzes taken yet"
              : `${stats.taken} ${stats.taken === 1 ? "quiz" : "quizzes"} · avg ${stats.avg}%`}
          </Text>
        ) : null}
      </View>
      {stats && stats.avg !== null ? (
        <Text style={{ color: band(stats.avg), fontWeight: "900", fontVariant: ["tabular-nums"] }}>
          {stats.avg}%
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={C.faint} />
    </Pressable>
  );
}
