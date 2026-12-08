import { Text, View } from "react-native";

import type { SessionStatus } from "@/types/session.types";

const STATUS_STYLE: Record<SessionStatus, { label: string; fg: string; bg: string }> = {
  waiting: { label: "Waiting", fg: "#EAB308", bg: "#3A3010" },
  active: { label: "Live", fg: "#4ADE80", bg: "#14291D" },
  completed: { label: "Completed", fg: "#B69AFF", bg: "#2A203B" },
  cancelled: { label: "Cancelled", fg: "#AAAAAA", bg: "#252525" },
};

export default function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: s.bg }}>
      <Text style={{ color: s.fg, fontSize: 12, fontWeight: "700" }}>{s.label}</Text>
    </View>
  );
}
