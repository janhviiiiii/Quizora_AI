// Create / edit classroom form (name, optional subject and batch).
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
  CLASSROOM_LIMITS,
  validateClassroomInput,
} from "@/services/classroom.service";
import type { ClassroomInput } from "@/types/classroom.types";

type Props = {
  title: string;
  submitLabel: string;
  initialValue?: ClassroomInput;
  onSubmit: (input: ClassroomInput) => Promise<void>;
  onCancel: () => void;
};

const EMPTY: ClassroomInput = { name: "", subject: "", batch: "" };

export default function ClassroomForm({
  title,
  submitLabel,
  initialValue = EMPTY,
  onSubmit,
  onCancel,
}: Props) {
  const [value, setValue] = useState<ClassroomInput>(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  const update = (patch: Partial<ClassroomInput>) => {
    setValue((previous) => ({ ...previous, ...patch }));
    setError("");
  };

  const handleSubmit = async () => {
    if (savingRef.current) return;

    const validationError = validateClassroomInput(value);
    if (validationError) {
      setError(validationError);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await onSubmit(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the classroom.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionHeading}>{title}</Text>

      <Text style={styles.label}>Classroom Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. MCA Sem 1 - Java"
        placeholderTextColor="#777777"
        maxLength={CLASSROOM_LIMITS.name}
        editable={!saving}
        value={value.name}
        onChangeText={(name) => update({ name })}
      />

      <Text style={styles.label}>Subject (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Java for Software Development"
        placeholderTextColor="#777777"
        maxLength={CLASSROOM_LIMITS.subject}
        editable={!saving}
        value={value.subject}
        onChangeText={(subject) => update({ subject })}
      />

      <Text style={styles.label}>Batch (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. 2026-28"
        placeholderTextColor="#777777"
        maxLength={CLASSROOM_LIMITS.batch}
        editable={!saving}
        value={value.batch}
        onChangeText={(batch) => update({ batch })}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[
            styles.primaryButton,
            { marginTop: 0, flexGrow: 1 },
            saving && styles.disabledButton,
          ]}
          disabled={saving}
          onPress={handleSubmit}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color="#0B0B0B" />
          ) : (
            <Ionicons name="checkmark" size={18} color="#0B0B0B" />
          )}
          <Text style={styles.primaryButtonText}>
            {saving ? "Saving..." : submitLabel}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.secondaryButton, saving && styles.disabledButton]}
          disabled={saving}
          onPress={onCancel}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
