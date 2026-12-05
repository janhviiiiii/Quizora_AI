// Student "Join Classroom" card: validates the code, joins via RPC.
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { styles } from "@/features/teacher/generate.styles";
import {
  classroomService,
  validateClassroomCode,
} from "@/services/classroom.service";

export default function JoinClassroomCard({
  onJoined,
}: {
  onJoined: () => void | Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const joiningRef = useRef(false);

  const handleJoin = async () => {
    if (joiningRef.current) return;

    const validationError = validateClassroomCode(code);
    if (validationError) {
      setError(validationError);
      return;
    }

    joiningRef.current = true;
    setJoining(true);
    setError("");
    setMessage("");
    try {
      await classroomService.joinClassroom(code);
      setCode("");
      setMessage("You have joined the classroom.");
      await onJoined();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to join the classroom.");
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionHeading}>Join a Classroom</Text>
      <Text style={styles.subtitle}>Enter the classroom code shared by your teacher.</Text>

      <TextInput
        style={[styles.input, { letterSpacing: 4, fontWeight: "700" }]}
        placeholder="e.g. JAVA26"
        placeholderTextColor="#777777"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={10}
        editable={!joining}
        value={code}
        onChangeText={(value) => {
          setCode(value.toUpperCase());
          setError("");
          setMessage("");
        }}
        onSubmitEditing={handleJoin}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {message ? <Text style={styles.successText}>{message}</Text> : null}

      <TouchableOpacity
        style={[styles.primaryButton, { marginTop: 0 }, joining && styles.disabledButton]}
        disabled={joining}
        onPress={handleJoin}
        accessibilityRole="button"
      >
        {joining ? (
          <ActivityIndicator color="#0B0B0B" />
        ) : (
          <Ionicons name="enter-outline" size={18} color="#0B0B0B" />
        )}
        <Text style={styles.primaryButtonText}>
          {joining ? "Joining..." : "Join Classroom"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
