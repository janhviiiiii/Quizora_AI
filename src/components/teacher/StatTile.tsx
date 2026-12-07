// Compact statistic tile used on the teacher/student dashboards and analytics.
//
// Sizing is flex-based so tiles never overflow their row: each tile starts at
// `basis` (a percentage for a fixed column count, or a minimum width in px)
// and grows to share any remaining space. Percent bases must leave room for
// the 12px row gap (e.g. 2 columns -> "45%", 3 -> "30%").
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Text, View } from "react-native";

import { FadeIn } from "@/components/live/motion";

export default function StatTile({
  label,
  value,
  icon,
  tint = "#B69AFF",
  hint,
  loading = false,
  basis = 150,
}: {
  label: string;
  value: string | number | null | undefined;
  icon: keyof typeof Ionicons.glyphMap;
  tint?: string;
  hint?: string;
  loading?: boolean;
  basis?: number | `${number}%`;
}) {
  return (
    <FadeIn
      triggerKey={loading ? "loading" : "ready"}
      style={{
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: basis,
        minWidth: 0,
        backgroundColor: "#171717",
        borderWidth: 1,
        borderColor: "#292929",
        borderRadius: 16,
        padding: 14,
        gap: 4,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <Text
          style={{ flex: 1, minWidth: 0, color: "#AAAAAA", fontSize: 13, fontWeight: "600", lineHeight: 18 }}
          numberOfLines={2}
        >
          {label}
        </Text>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: `${tint}22`,
            flexShrink: 0,
          }}
        >
          <Ionicons name={icon} size={17} color={tint} />
        </View>
      </View>
      {loading ? (
        <ActivityIndicator color="#B69AFF" style={{ alignSelf: "flex-start", marginVertical: 6 }} />
      ) : (
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 26,
            fontWeight: "900",
            fontVariant: ["tabular-nums"],
          }}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value ?? "–"}
        </Text>
      )}
      {hint ? (
        <Text style={{ color: "#777777", fontSize: 12 }} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </FadeIn>
  );
}
