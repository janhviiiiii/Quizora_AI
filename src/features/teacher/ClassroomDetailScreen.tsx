// Teacher classroom details: code, edit, enrolled students, remove, delete.
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import ClassroomForm from "@/components/classroom/ClassroomForm";
import RefreshButton from "@/components/RefreshButton";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { styles } from "@/features/teacher/generate.styles";
import { confirmAction } from "@/lib/confirm";
import { shareClassroomCode, shareCodeLabel } from "@/lib/share-code";
import { classroomService } from "@/services/classroom.service";
import type {
  Classroom,
  ClassroomInput,
  ClassroomStudent,
} from "@/types/classroom.types";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ClassroomDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const fetchData = useCallback(
    () =>
      Promise.all([
        classroomService.getClassroom(id ?? ""),
        classroomService.getClassroomStudents(id ?? ""),
      ])
        .then(([room, list]) => {
          setClassroom(room);
          setStudents(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load the classroom.");
        })
        .finally(() => setLoading(false)),
    [id],
  );

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Pick up students joining or leaving while this screen is open.
  useFocusPolling(fetchData);

  const retry = () => {
    setLoading(true);
    void fetchData();
  };

  const handleUpdate = async (input: ClassroomInput) => {
    await classroomService.updateClassroom(id ?? "", input);
    setEditing(false);
    setMessage("Classroom details updated.");
    await fetchData();
  };

  const handleShare = async () => {
    if (!classroom) return;
    const result = await shareClassroomCode(classroom.join_code, classroom.name);
    if (result === "copied") setMessage(`Code ${classroom.join_code} copied.`);
    if (result === "failed") setMessage("Could not copy the code. Please copy it manually.");
  };

  const handleRemove = async (student: ClassroomStudent) => {
    if (busyId) return;
    const confirmed = await confirmAction(
      "Remove student?",
      `${student.full_name} will be removed from this classroom. They can rejoin with the classroom code.`,
      "Remove",
    );
    if (!confirmed) return;

    setBusyId(student.student_id);
    setMessage("");
    setError("");
    try {
      await classroomService.removeStudent(id ?? "", student.student_id);
      setMessage(`${student.full_name} was removed.`);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove the student.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveAll = async () => {
    if (busyId || students.length === 0) return;
    const count = students.length;
    const confirmed = await confirmAction(
      "Remove all students?",
      `All ${count} ${count === 1 ? "student" : "students"} will be removed from this classroom. They can rejoin with the classroom code.`,
      "Remove All",
    );
    if (!confirmed) return;

    setBusyId("remove-all");
    setMessage("");
    setError("");
    try {
      const removed = await classroomService.removeAllStudents(id ?? "");
      setMessage(
        `${removed} ${removed === 1 ? "student was" : "students were"} removed. You can now delete this classroom.`,
      );
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove students.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (busyId || !classroom) return;
    const confirmed = await confirmAction(
      "Delete classroom?",
      `"${classroom.name}" will be permanently deleted.`,
      "Delete",
    );
    if (!confirmed) return;

    setBusyId("delete");
    setError("");
    try {
      await classroomService.deleteClassroom(classroom.id);
      router.replace("/(teacher)/students" as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete the classroom.");
      setBusyId(null);
    }
  };

  const backButton = (
    <View style={styles.rowBetween}>
      <TouchableOpacity
        style={styles.secondaryButton}
        onPress={() => router.replace("/(teacher)/students" as never)}
        accessibilityRole="button"
      >
        <Ionicons name="arrow-back" size={18} color="#B69AFF" />
        <Text style={styles.secondaryButtonText}>Classrooms</Text>
      </TouchableOpacity>
      <RefreshButton onRefresh={fetchData} />
    </View>
  );

  let body;

  if (loading && !classroom) {
    body = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading classroom...</Text>
      </View>
    );
  } else if (!classroom) {
    body = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>
          {error || "Classroom not found."}
        </Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={retry}>
          <Ionicons name="refresh" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  } else {
    const isEmpty = students.length === 0;
    const q = query.trim().toLowerCase();
    const visibleStudents = q
      ? students.filter((s) => s.full_name.toLowerCase().includes(q))
      : students;

    body = (
      <>
        <View style={styles.headingContainer}>
          <Text style={styles.heading}>{classroom.name}</Text>
          {classroom.subject || classroom.batch ? (
            <Text style={styles.subtitle}>
              {[classroom.subject, classroom.batch].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
        </View>

        {message ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle-outline" size={20} color="#4ADE80" />
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={20} color="#F87171" />
            <Text style={[styles.errorText, { flexShrink: 1 }]}>{error}</Text>
          </View>
        ) : null}

        {/* Class code */}
        <View style={styles.card}>
          <Text style={styles.label}>Classroom Code</Text>
          <Text
            selectable
            style={[styles.heading, { color: "#B69AFF", letterSpacing: 6 }]}
          >
            {classroom.join_code}
          </Text>
          <Text style={styles.hintText}>
            Students enter this code to join the classroom.
          </Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={handleShare}
              accessibilityRole="button"
            >
              <Ionicons name="copy-outline" size={16} color="#B69AFF" />
              <Text style={styles.secondaryButtonText}>{shareCodeLabel}</Text>
            </TouchableOpacity>
            {!editing && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => {
                  setMessage("");
                  setEditing(true);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="create-outline" size={16} color="#B69AFF" />
                <Text style={styles.secondaryButtonText}>Edit Details</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {editing && (
          <ClassroomForm
            title="Edit Classroom"
            submitLabel="Save Changes"
            initialValue={{
              name: classroom.name,
              subject: classroom.subject ?? "",
              batch: classroom.batch ?? "",
            }}
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
          />
        )}

        {/* Enrolled students */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionHeading}>
            Enrolled Students ({students.length})
          </Text>
          {!isEmpty && (
            <TouchableOpacity
              style={[styles.dangerButton, busyId !== null && styles.disabledButton]}
              disabled={busyId !== null}
              onPress={handleRemoveAll}
              accessibilityRole="button"
            >
              {busyId === "remove-all" ? (
                <ActivityIndicator color="#F87171" />
              ) : (
                <Ionicons name="people-outline" size={16} color="#F87171" />
              )}
              <Text style={styles.dangerButtonText}>Remove All Students</Text>
            </TouchableOpacity>
          )}
        </View>

        {!isEmpty && students.length > 1 ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: "#292929",
              backgroundColor: "#171717",
            }}
          >
            <Ionicons name="search" size={16} color="#AAAAAA" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search students by name"
              placeholderTextColor="#777777"
              autoCorrect={false}
              style={{ flex: 1, color: "#FFFFFF", fontSize: 15, paddingVertical: 10 }}
              accessibilityLabel="Search students by name"
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery("")} accessibilityLabel="Clear search" hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#777777" />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {isEmpty ? (
          <View style={[styles.card, styles.centered]}>
            <Ionicons name="person-add-outline" size={28} color="#B69AFF" />
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              No students yet. Share the classroom code so students can join.
            </Text>
          </View>
        ) : visibleStudents.length === 0 ? (
          <View style={[styles.card, styles.centered]}>
            <Ionicons name="search-outline" size={24} color="#B69AFF" />
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              No students match &quot;{query.trim()}&quot;.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {visibleStudents.map((student) => (
              <View key={student.student_id} style={[styles.quizCard, styles.listRow]}>
                <View style={[styles.listRowMain, { gap: 4 }]}>
                  <Text style={styles.quizTitle}>{student.full_name}</Text>
                  <Text style={styles.metaText}>
                    Joined {formatDate(student.joined_at)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.dangerButton,
                    busyId !== null && styles.disabledButton,
                  ]}
                  disabled={busyId !== null}
                  onPress={() => handleRemove(student)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${student.full_name}`}
                >
                  {busyId === student.student_id ? (
                    <ActivityIndicator color="#F87171" />
                  ) : (
                    <Ionicons name="person-remove-outline" size={16} color="#F87171" />
                  )}
                  <Text style={styles.dangerButtonText}>Remove</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Delete (empty classrooms only, also enforced by RLS) */}
        <TouchableOpacity
          style={[
            styles.dangerButton,
            (!isEmpty || busyId !== null) && styles.disabledButton,
          ]}
          disabled={!isEmpty || busyId !== null}
          onPress={handleDelete}
          accessibilityRole="button"
        >
          {busyId === "delete" ? (
            <ActivityIndicator color="#F87171" />
          ) : (
            <Ionicons name="trash-outline" size={18} color="#F87171" />
          )}
          <Text style={styles.dangerButtonText}>Delete Classroom</Text>
        </TouchableOpacity>
        {!isEmpty && (
          <Text style={[styles.hintText, { textAlign: "center" }]}>
            Use &quot;Remove All Students&quot; above before deleting this classroom.
          </Text>
        )}
      </>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {backButton}
      {body}
    </ScrollView>
  );
}
