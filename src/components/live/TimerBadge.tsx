// Countdown display driven by server-synchronized remaining seconds.
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

export default function TimerBadge({
  seconds,
  urgentAt = 30,
}: {
  seconds: number;
  urgentAt?: number;
}) {
  const urgent = seconds <= urgentAt;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const label =
    hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;

  return (
    <View
      accessibilityRole="timer"
      accessibilityLabel={`${seconds} seconds remaining`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: urgent ? "#F87171" : "#B69AFF",
        backgroundColor: urgent ? "#321B1B" : "#2A203B",
      }}
    >
      <Ionicons name="time-outline" size={16} color={urgent ? "#F87171" : "#B69AFF"} />
      <Text
        style={{
          color: urgent ? "#F87171" : "#B69AFF",
          fontSize: 16,
          fontWeight: "800",
          fontVariant: ["tabular-nums"],
        }}
      >
        {label}
      </Text>
    </View>
  );
}
