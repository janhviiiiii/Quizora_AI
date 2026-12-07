// Teacher "Students": classrooms, class codes and enrolled student counts.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import ClassroomForm from "@/components/classroom/ClassroomForm";
import RefreshButton from "@/components/RefreshButton";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { styles } from "@/features/teacher/generate.styles";
import { shareClassroomCode, shareCodeLabel } from "@/lib/share-code";
import { classroomService } from "@/services/classroom.service";
import type { ClassroomInput, ClassroomSummary } from "@/types/classroom.types";

export default function StudentsScreen() {
  const router = useRouter();

  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [uniqueStudents, setUniqueStudents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);

  // State updates happen only in async callbacks.
  const fetchData = useCallback(
    () =>
      Promise.all([
        classroomService.listClassrooms(),
        classroomService.countUniqueStudents(),
      ])
        .then(([list, students]) => {
          setClassrooms(list);
          setUniqueStudents(students);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load classrooms.");
        })
        .finally(() => setLoading(false)),
    [],
  );

  // "?create=1" (dashboard quick action) opens the create form once.
  const { create } = useLocalSearchParams<{ create?: string }>();
  useFocusEffect(
    useCallback(() => {
      void fetchData();
      if (create === "1") {
        setShowForm(true);
        router.setParams({ create: undefined });
      }
    }, [fetchData, create, router]),
  );

  // Pick up students joining or leaving while this screen is open.
  useFocusPolling(fetchData);

  const retry = () => {
    setLoading(true);
    void fetchData();
  };

  const handleCreate = async (input: ClassroomInput) => {
    const classroom = await classroomService.createClassroom(input);
    setShowForm(false);
    setMessage(`Classroom created. Share code ${classroom.join_code} with your students.`);
    await fetchData();
  };

  const handleShare = async (classroom: ClassroomSummary) => {
    const result = await shareClassroomCode(classroom.join_code, classroom.name);
    if (result === "copied") setMessage(`Code ${classroom.join_code} copied.`);
    if (result === "failed") setMessage("Could not copy the code. Please copy it manually.");
  };

  let content;

  if (loading && classrooms.length === 0) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#B69AFF" />
        <Text style={styles.subtitle}>Loading classrooms...</Text>
      </View>
    );
  } else if (error && classrooms.length === 0) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="alert-circle-outline" size={30} color="#F87171" />
        <Text style={[styles.errorText, { textAlign: "center" }]}>{error}</Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={retry}>
          <Ionicons name="refresh" size={18} color="#B69AFF" />
          <Text style={styles.secondaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (classrooms.length === 0) {
    content = (
      <View style={[styles.card, styles.centered]}>
        <Ionicons name="people-outline" size={30} color="#B69AFF" />
        <Text style={styles.sectionHeading}>No classrooms yet</Text>
        <Text style={[styles.subtitle, { textAlign: "center" }]}>
          Create a classroom and share its code so students can join.
        </Text>
      </View>
    );
  } else {
    content = classrooms.map((classroom) => (
      <View key={classroom.id} style={styles.quizCard}>
        <Text style={styles.quizTitle} numberOfLines={2}>
          {classroom.name}
        </Text>
        {classroom.subject || classroom.batch ? (
          <Text style={styles.metaText} numberOfLines={1}>
            {[classroom.subject, classroom.batch].filter(Boolean).join(" · ")}
          </Text>
        ) : null}

        <View style={styles.metaRow}>
          <View style={styles.badge}>
            <Text style={[styles.badgeText, { letterSpacing: 2 }]} selectable>
              {classroom.join_code}
            </Text>
          </View>
          <Text style={styles.metaText}>
            {classroom.student_count}{" "}
            {classroom.student_count === 1 ? "student" : "students"}
          </Text>
        </View>

        <View style={[styles.buttonRow, { marginTop: 6 }]}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => handleShare(classroom)}
            accessibilityRole="button"
          >
            <Ionicons name="copy-outline" size={16} color="#B69AFF" />
            <Text style={styles.secondaryButtonText}>{shareCodeLabel}</Text>
          </TouchableOpacity>

          <Pressable
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && { opacity: 0.8 },
            ]}
            onPress={() => router.push(`/(teacher)/classroom/${classroom.id}` as never)}
            accessibilityRole="button"
          >
            <Ionicons name="people-outline" size={16} color="#B69AFF" />
            <Text style={styles.secondaryButtonText}>View Students</Text>
          </Pressable>
        </View>
      </View>
    ));
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headingContainer}>
        <Text style={styles.heading}>Students</Text>
        <Text style={styles.subtitle}>
          Manage your classrooms and enrolled students.
        </Text>
      </View>

      {/* Stats from the database */}
      <View style={styles.buttonRow}>
        <View style={[styles.quizCard, { flexGrow: 1, minWidth: 140 }]}>
          <Text style={styles.metaText}>Total classrooms</Text>
          <Text style={styles.heading}>{loading && !classrooms.length ? "–" : classrooms.length}</Text>
        </View>
        <View style={[styles.quizCard, { flexGrow: 1, minWidth: 140 }]}>
          <Text style={styles.metaText}>Unique students</Text>
          <Text style={styles.heading}>{loading && !classrooms.length ? "–" : uniqueStudents}</Text>
        </View>
      </View>

      {message ? (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle-outline" size={20} color="#4ADE80" />
          <Text style={styles.successText}>{message}</Text>
        </View>
      ) : null}

      {showForm ? (
        <ClassroomForm
          title="Create Classroom"
          submitLabel="Create Classroom"
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
        />
      ) : (
        <TouchableOpacity
          style={[styles.primaryButton, { marginTop: 0 }]}
          onPress={() => {
            setMessage("");
            setShowForm(true);
          }}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={20} color="#0B0B0B" />
          <Text style={styles.primaryButtonText}>Create Classroom</Text>
        </TouchableOpacity>
      )}

      <View style={styles.rowBetween}>
        <Text style={styles.sectionHeading}>My Classrooms</Text>
        <RefreshButton onRefresh={fetchData} />
      </View>
      <View style={{ gap: 12 }}>{content}</View>
    </ScrollView>
  );
}
