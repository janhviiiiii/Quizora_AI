// Remaining daily AI generations, e.g. "3 of 5 AI generations left today · resets 1:30 PM".
import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import type { AiQuota } from "@/types/quiz.types";

function resetTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function AiQuotaBadge({ quota }: { quota: AiQuota }) {
  const reset = resetTime(quota.resets_at);
  const empty = quota.remaining <= 0;
  const color = quota.paused || empty ? "#F87171" : quota.remaining === 1 ? "#FBBF24" : "#B69AFF";

  const text = quota.paused
    ? "AI generation is paused for a moment to protect the shared quota. Try again shortly."
    : empty
      ? `No AI generations left today${reset ? ` · resets ${reset}` : ""}`
      : `${quota.remaining} of ${quota.limit} AI generation${quota.limit === 1 ? "" : "s"} left today${
          reset ? ` · resets ${reset}` : ""
        }`;

  return (
    <View
      accessibilityRole="text"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        alignSelf: "flex-start",
        maxWidth: "100%",
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: `${color}55`,
        backgroundColor: `${color}14`,
      }}
    >
      <Ionicons name={quota.paused || empty ? "alert-circle-outline" : "sparkles-outline"} size={15} color={color} />
      <Text style={{ color, fontWeight: "700", fontSize: 13, flexShrink: 1 }}>{text}</Text>
    </View>
  );
}
