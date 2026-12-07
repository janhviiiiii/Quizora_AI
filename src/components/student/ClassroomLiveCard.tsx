// "Live now in your classroom": one-tap join for a classroom live quiz the
// student has not joined yet (no need to ask for the room code).
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { PulseDot } from "@/components/live/motion";
import { C } from "@/components/student/ui";
import { sessionService } from "@/services/session.service";
import type { ClassroomLiveSession } from "@/types/session.types";

export default function ClassroomLiveCard({
  session,
  showClassroom = true,
}: {
  session: ClassroomLiveSession;
  showClassroom?: boolean;
}) {
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const live = session.status === "active";

  const join = async () => {
    if (busy.current) return;
    busy.current = true;
    setJoining(true);
    setError("");
    try {
      const id = await sessionService.joinSession(session.room_code);
      router.push(`/live/${id}` as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to join the quiz.");
    } finally {
      busy.current = false;
      setJoining(false);
    }
  };

  return (
    <LinearGradient
      colors={live ? ["#173225", "#121A16"] : ["#2A1F4A", "#17131F"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        borderRadius: 18,
        borderWidth: 1,
        borderColor: live ? "#2F6B45" : "#3A2F55",
        padding: 16,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {live ? <PulseDot /> : <Ionicons name="hourglass-outline" size={13} color={C.primary} />}
            <Text style={{ color: live ? C.success : C.primary, fontSize: 11, fontWeight: "900", letterSpacing: 0.5 }}>
              {live ? "LIVE NOW" : "WAITING TO START"}
              {showClassroom ? ` · ${session.classroom_name.toUpperCase()}` : ""}
            </Text>
          </View>
          <Text style={{ color: C.text, fontWeight: "800", fontSize: 16 }} numberOfLines={2}>
            {session.quiz_title}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>
            {session.total_questions} questions · room {session.room_code}
          </Text>
        </View>
        <Pressable
          onPress={() => void join()}
          disabled={joining}
          accessibilityRole="button"
          accessibilityLabel={`Join ${session.quiz_title}`}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 16,
            minHeight: 42,
            borderRadius: 12,
            backgroundColor: live ? C.success : C.primary,
            opacity: joining ? 0.7 : pressed ? 0.85 : 1,
          })}
        >
          {joining ? (
            <ActivityIndicator size="small" color="#0B0B0B" />
          ) : (
            <Ionicons name="enter-outline" size={18} color="#0B0B0B" />
          )}
          <Text style={{ color: "#0B0B0B", fontWeight: "900" }}>Join</Text>
        </Pressable>
      </View>
      {error ? <Text style={{ color: C.danger, fontSize: 13 }}>{error}</Text> : null}
    </LinearGradient>
  );
}
