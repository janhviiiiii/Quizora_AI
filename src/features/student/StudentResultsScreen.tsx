// Student results: performance summary, achievements, topic strengths,
// score trend and a searchable, filterable history grouped by month.
// Every figure comes from the student's own completed quizzes.
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";

import BarChart from "@/components/analytics/BarChart";
import { SegmentedTabs } from "@/components/analytics/Controls";
import { FadeIn, ProgressBar } from "@/components/live/motion";
import RefreshButton from "@/components/RefreshButton";
import StudentScreen from "@/components/student/StudentScreen";
import {
  AttemptRow,
  C,
  Empty,
  LinkText,
  MiniStat,
  PageHeader,
  Section,
  band,
  bandLabel,
  pct,
} from "@/components/student/ui";
import { shareText } from "@/lib/share-code";
import { achievements, shareMessage, summarize, topicStats, type Achievement } from "@/lib/student-stats";
import { sessionService } from "@/services/session.service";
import type { MyLiveResult } from "@/types/session.types";

type Filter = "all" | "podium" | "review";
type Sort = "newest" | "score" | "rank";

const SORTS: { value: Sort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "score", label: "Top score" },
  { value: "rank", label: "Best rank" },
];

function monthLabel(value: string | null) {
  if (!value) return "Undated";
  return new Date(value).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

// ---------------------------------------------------------------------------

function AchievementBadge({ a }: { a: Achievement }) {
  return (
    <View
      accessibilityLabel={`${a.title}: ${a.earned ? "earned" : `locked, ${a.current} of ${a.target}`}. ${a.description}`}
      style={{
        flexGrow: 1,
        flexBasis: 150,
        minWidth: 0,
        padding: 12,
        gap: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: a.earned ? "#5C4A1A" : C.border,
        backgroundColor: a.earned ? "#1F1A10" : C.row,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: a.earned ? "#3A2E10" : "#222027",
          }}
        >
          <Ionicons name={a.earned ? a.icon : "lock-closed-outline"} size={16} color={a.earned ? C.warning : C.faint} />
        </View>
        <Text
          style={{ flex: 1, color: a.earned ? C.text : C.muted, fontWeight: "800", fontSize: 13 }}
          numberOfLines={2}
        >
          {a.title}
        </Text>
      </View>
      <Text style={{ color: C.faint, fontSize: 12, lineHeight: 17 }} numberOfLines={2}>
        {a.description}
      </Text>
      {a.earned ? (
        <Text style={{ color: C.warning, fontSize: 12, fontWeight: "800" }}>Earned</Text>
      ) : (
        <View style={{ gap: 4 }}>
          <ProgressBar value={a.current / a.target} color={C.primary} height={5} />
          <Text style={{ color: C.faint, fontSize: 11 }}>
            {a.current}/{a.target}
          </Text>
        </View>
      )}
    </View>
  );
}

function TopicRow({ topic, avg, taken, tag }: { topic: string; avg: number; taken: number; tag?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, color: C.text, fontWeight: "700" }} numberOfLines={1}>
          {topic}
        </Text>
        {tag ? (
          <Text style={{ color: tag === "Strength" ? C.success : C.warning, fontSize: 11, fontWeight: "800" }}>
            {tag.toUpperCase()}
          </Text>
        ) : null}
        <Text style={{ color: band(avg), fontWeight: "900", fontVariant: ["tabular-nums"] }}>{avg}%</Text>
      </View>
      <ProgressBar value={avg / 100} color={band(avg)} height={6} />
      <Text style={{ color: C.faint, fontSize: 11 }}>
        {taken} {taken === 1 ? "quiz" : "quizzes"}
      </Text>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: active ? C.primary : C.border,
        backgroundColor: active ? C.primarySoft : pressed ? C.rowPressed : "transparent",
      })}
    >
      <Text style={{ color: active ? C.primary : C.muted, fontWeight: "700", fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------

export default function StudentResultsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 960;

  const [results, setResults] = useState<MyLiveResult[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [toast, setToast] = useState("");

  const fetchResults = useCallback(
    () =>
      sessionService
        .getMyResults()
        .then((list) => {
          setResults(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load your results.");
        }),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchResults();
    }, [fetchResults]),
  );

  const list = useMemo(() => results ?? [], [results]);
  const summary = useMemo(() => summarize(list), [list]);
  const badges = useMemo(() => achievements(list), [list]);
  const topics = useMemo(() => topicStats(list), [list]);
  const earned = badges.filter((b) => b.earned).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = list.filter((r) => {
      if (filter === "podium" && !(r.participant_count >= 2 && r.rank <= 3)) return false;
      if (filter === "review" && pct(r) >= 50) return false;
      if (!q) return true;
      return [r.quiz_title, r.topic, r.classroom_name].some((v) => v?.toLowerCase().includes(q));
    });
    const sorted = [...filtered];
    if (sort === "score") sorted.sort((a, b) => pct(b) - pct(a));
    if (sort === "rank") sorted.sort((a, b) => a.rank - b.rank || pct(b) - pct(a));
    return sorted;
  }, [list, query, filter, sort]);

  // Month groups only make sense in date order.
  const groups = useMemo(() => {
    if (sort !== "newest") return [{ label: "", items: visible }];
    const map = new Map<string, MyLiveResult[]>();
    for (const r of visible) {
      const label = monthLabel(r.ended_at);
      map.set(label, [...(map.get(label) ?? []), r]);
    }
    return [...map.entries()].map(([label, items]) => ({ label, items }));
  }, [visible, sort]);

  const onShare = async (r: MyLiveResult) => {
    const outcome = await shareText(shareMessage(r));
    setToast(outcome === "copied" ? "Result copied to clipboard." : outcome === "failed" ? "Unable to share right now." : "");
    if (outcome !== "shared") setTimeout(() => setToast(""), 2500);
  };

  const trend = list.slice(0, 12).reverse();
  const strongest = topics.length >= 2 ? topics[0] : null;
  const focus = topics.length >= 2 ? topics[topics.length - 1] : null;

  const header = (
    <PageHeader
      icon="bar-chart"
      title="My Results"
      subtitle="Your scores, ranks, achievements and progress."
      right={<RefreshButton onRefresh={fetchResults} />}
    />
  );

  if (results === null && !error) {
    return (
      <StudentScreen>
        {header}
        <View style={{ paddingVertical: 60, alignItems: "center" }}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      </StudentScreen>
    );
  }

  if (error && results === null) {
    return (
      <StudentScreen>
        {header}
        <Section title="Couldn't load results" icon="alert-circle-outline">
          <Empty
            icon="cloud-offline-outline"
            title="Something went wrong"
            text={error}
            action={<LinkText label="Try again" onPress={() => void fetchResults()} />}
          />
        </Section>
      </StudentScreen>
    );
  }

  if (list.length === 0) {
    return (
      <StudentScreen>
        {header}
        <Section title="No results yet" icon="sparkles-outline">
          <Empty
            icon="bar-chart-outline"
            title="Your results will appear here"
            text="Join a live quiz with the room code from your teacher. Your score, rank, answer review and achievements show up here once it ends."
            action={<LinkText label="Go to Home to join a quiz" onPress={() => router.push("/(app)" as never)} />}
          />
        </Section>
        <Section title={`Achievements · 0/${badges.length}`} icon="ribbon-outline">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {badges.slice(0, 4).map((a) => (
              <AchievementBadge key={a.id} a={a} />
            ))}
          </View>
        </Section>
      </StudentScreen>
    );
  }

  const avg = summary.avg ?? 0;

  return (
    <StudentScreen>
      {header}

      {/* Summary hero */}
      <FadeIn triggerKey="summary">
        <LinearGradient
          colors={["#2A1F4A", "#17131F"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 22, borderWidth: 1, borderColor: "#3A2F55", padding: 20, gap: 16 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <View
              style={{
                width: 92,
                height: 92,
                borderRadius: 46,
                borderWidth: 6,
                borderColor: band(avg),
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#0F0D14",
              }}
            >
              <Text style={{ color: C.text, fontSize: 24, fontWeight: "900", fontVariant: ["tabular-nums"] }}>
                {avg}%
              </Text>
              <Text style={{ color: C.faint, fontSize: 10, fontWeight: "700" }}>AVERAGE</Text>
            </View>
            <View style={{ flex: 1, minWidth: 180, gap: 6 }}>
              <Text style={{ color: band(avg), fontWeight: "900", fontSize: 18 }}>{bandLabel(avg)}</Text>
              <Text style={{ color: C.muted, lineHeight: 20 }}>
                {summary.correct} of {summary.questions} questions answered correctly across {summary.taken}{" "}
                {summary.taken === 1 ? "quiz" : "quizzes"}.
              </Text>
              {summary.trend !== null ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons
                    name={summary.trend >= 0 ? "trending-up" : "trending-down"}
                    size={16}
                    color={summary.trend >= 0 ? C.success : C.danger}
                  />
                  <Text style={{ color: summary.trend >= 0 ? C.success : C.danger, fontWeight: "700", fontSize: 13 }}>
                    {summary.trend >= 0 ? "+" : ""}
                    {summary.trend} pts vs your previous 3 quizzes
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          <View
            style={{
              flexDirection: "row",
              borderTopWidth: 1,
              borderTopColor: "#3A2F55",
              paddingTop: 14,
            }}
          >
            <MiniStat label="Quizzes" value={String(summary.taken)} icon="document-text-outline" tint={C.primary} />
            <MiniStat label="Best score" value={summary.best === null ? "–" : `${summary.best}%`} icon="star-outline" tint={C.warning} />
            <MiniStat label="Top-3 finishes" value={String(summary.podiums)} icon="podium-outline" tint="#C9CED6" />
            <MiniStat label="Wins" value={String(summary.wins)} icon="trophy-outline" tint="#F5C451" />
          </View>
        </LinearGradient>
      </FadeIn>

      {/* Trend + topics */}
      <FadeIn triggerKey="insights" delay={80} style={{ flexDirection: wide ? "row" : "column", gap: 16 }}>
        <Section fill={wide} title="Score trend" icon="stats-chart-outline">
          <BarChart
            data={trend.map((r, i) => ({
              key: r.session_id,
              label: `Q${i + 1}`,
              value: Math.round(pct(r)),
              detail: `${r.quiz_title} · ${r.score}/${r.total_questions} (${Math.round(pct(r))}%) · rank #${r.rank} of ${r.participant_count}`,
            }))}
            max={100}
            height={150}
            emptyHint="Your scores will appear here after your first quiz."
            defaultDetail={`Last ${trend.length} ${trend.length === 1 ? "quiz" : "quizzes"}, oldest to newest · tap a bar`}
          />
        </Section>

        <Section fill={wide} title="Topics" icon="layers-outline">
          {topics.length < 2 ? (
            <>
              {topics.map((t) => (
                <TopicRow key={t.topic} topic={t.topic} avg={t.avg} taken={t.taken} />
              ))}
              <Text style={{ color: C.faint, fontSize: 12, lineHeight: 18 }}>
                Take quizzes on more topics to see your strengths and focus areas.
              </Text>
            </>
          ) : (
            <View style={{ gap: 14 }}>
              {strongest ? (
                <TopicRow topic={strongest.topic} avg={strongest.avg} taken={strongest.taken} tag="Strength" />
              ) : null}
              {focus && focus.topic !== strongest?.topic ? (
                <TopicRow topic={focus.topic} avg={focus.avg} taken={focus.taken} tag="Focus area" />
              ) : null}
              {topics.slice(1, -1).slice(0, 4).map((t) => (
                <TopicRow key={t.topic} topic={t.topic} avg={t.avg} taken={t.taken} />
              ))}
            </View>
          )}
        </Section>
      </FadeIn>

      {/* Achievements */}
      <FadeIn triggerKey="badges" delay={140}>
        <Section
          title={`Achievements · ${earned}/${badges.length}`}
          icon="ribbon-outline"
          right={
            <LinkText
              label={showAllBadges ? "Show less" : "Show all"}
              onPress={() => setShowAllBadges((v) => !v)}
            />
          }
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {(showAllBadges
              ? badges
              : [...badges].sort((a, b) => Number(b.earned) - Number(a.earned)).slice(0, wide ? 4 : 2)
            ).map((a) => (
              <AchievementBadge key={a.id} a={a} />
            ))}
          </View>
        </Section>
      </FadeIn>

      {/* History */}
      <FadeIn triggerKey="history" delay={200}>
        <Section title={`Quiz history · ${list.length}`} icon="time-outline">
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 12,
              minHeight: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: C.border,
              backgroundColor: C.row,
            }}
          >
            <Ionicons name="search" size={16} color={C.faint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search by quiz, topic or classroom"
              placeholderTextColor={C.faint}
              style={{ flex: 1, color: C.text, paddingVertical: 10, fontSize: 14 }}
              autoCapitalize="none"
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={C.faint} />
              </Pressable>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
            <SegmentedTabs<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", icon: "list-outline" },
                { value: "podium", label: "Top 3", icon: "medal-outline" },
                { value: "review", label: "Below 50%", icon: "refresh-outline" },
              ]}
            />
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {SORTS.map((s) => (
                <Chip key={s.value} label={s.label} active={sort === s.value} onPress={() => setSort(s.value)} />
              ))}
            </View>
          </View>

          {toast ? <Text style={{ color: C.success, fontSize: 13 }}>{toast}</Text> : null}

          {visible.length === 0 ? (
            <Empty
              icon="search-outline"
              title="No matching results"
              text="Try a different search or filter."
              action={
                <LinkText
                  label="Clear filters"
                  onPress={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                />
              }
            />
          ) : (
            <View style={{ gap: 14 }}>
              {groups.map((g) => (
                <View key={g.label || "all"} style={{ gap: 8 }}>
                  {g.label ? (
                    <Text style={{ color: C.faint, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 }}>
                      {g.label.toUpperCase()}
                    </Text>
                  ) : null}
                  {g.items.map((r) => (
                    <AttemptRow
                      key={r.session_id}
                      r={r}
                      showContext
                      onPress={() => router.push(`/live/${r.session_id}` as never)}
                      onShare={() => void onShare(r)}
                    />
                  ))}
                </View>
              ))}
              <Text style={{ color: C.faint, fontSize: 12, textAlign: "center" }}>
                Tap a quiz to see the leaderboard and review your answers.
              </Text>
            </View>
          )}
        </Section>
      </FadeIn>
    </StudentScreen>
  );
}
