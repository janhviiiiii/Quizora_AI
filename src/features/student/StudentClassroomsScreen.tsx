// Student "My Classrooms": join by code and list joined classrooms with the
// student's own quiz count and average in each.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import JoinClassroomCard from "@/components/classroom/JoinClassroomCard";
import RefreshButton from "@/components/RefreshButton";
import StudentScreen from "@/components/student/StudentScreen";
import { C, ClassroomRow, Empty, LinkText, PageHeader, Section, pct } from "@/components/student/ui";
import { FadeIn } from "@/components/live/motion";
import { useFocusPolling } from "@/hooks/use-focus-polling";
import { classroomService } from "@/services/classroom.service";
import { sessionService } from "@/services/session.service";
import type { StudentClassroom } from "@/types/classroom.types";
import type { MyLiveResult } from "@/types/session.types";

export default function StudentClassroomsScreen() {
  const router = useRouter();
  const [classrooms, setClassrooms] = useState<StudentClassroom[] | null>(null);
  const [results, setResults] = useState<MyLiveResult[]>([]);
  const [error, setError] = useState("");

  const fetchClassrooms = useCallback(
    () =>
      classroomService
        .getMyClassrooms()
        .then((list) => {
          setClassrooms(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load classrooms.");
        }),
    [],
  );

  const fetchAll = useCallback(
    () =>
      Promise.all([
        fetchClassrooms(),
        // Optional: per-classroom stats. The list still works without them.
        sessionService.getMyResults().then(setResults).catch(() => undefined),
      ]).then(() => undefined),
    [fetchClassrooms],
  );

  useFocusEffect(
    useCallback(() => {
      void fetchAll();
    }, [fetchAll]),
  );

  // Reflect removal by a teacher while this screen is open.
  useFocusPolling(fetchClassrooms);

  const statsFor = useMemo(() => {
    const map = new Map<string, MyLiveResult[]>();
    for (const r of results) {
      if (!r.classroom_id) continue;
      map.set(r.classroom_id, [...(map.get(r.classroom_id) ?? []), r]);
    }
    return (id: string) => {
      const list = map.get(id) ?? [];
      return {
        taken: list.length,
        avg: list.length ? Math.round(list.reduce((s, r) => s + pct(r), 0) / list.length) : null,
      };
    };
  }, [results]);

  // Classroom stats need the detailed history; hide them if it is unavailable.
  const hasClassroomData = results.some((r) => r.classroom_id !== undefined);

  let content;
  if (classrooms === null && !error) {
    content = (
      <View style={{ paddingVertical: 30, alignItems: "center" }}>
        <ActivityIndicator size="large" color={C.primary} />
      </View>
    );
  } else if (error && !classrooms) {
    content = (
      <Empty
        icon="cloud-offline-outline"
        title="Couldn't load classrooms"
        text={error}
        action={<LinkText label="Try again" onPress={() => void fetchAll()} />}
      />
    );
  } else if (!classrooms || classrooms.length === 0) {
    content = (
      <Empty
        icon="school-outline"
        title="No classrooms yet"
        text="Ask your teacher for a classroom code and enter it above to join."
      />
    );
  } else {
    content = (
      <View style={{ gap: 8 }}>
        {classrooms.map((classroom) => (
          <ClassroomRow
            key={classroom.id}
            room={classroom}
            stats={hasClassroomData ? statsFor(classroom.id) : undefined}
            onPress={() => router.push(`/(app)/classes/${classroom.id}` as never)}
          />
        ))}
      </View>
    );
  }

  const count = classrooms?.length ?? 0;

  return (
    <StudentScreen>
      <PageHeader
        icon="school"
        title="My Classrooms"
        subtitle={
          count > 0
            ? `${count} joined ${count === 1 ? "classroom" : "classrooms"}`
            : "Join your teacher's classrooms to receive their live quizzes."
        }
        right={<RefreshButton onRefresh={fetchAll} />}
      />

      <FadeIn triggerKey="join">
        <JoinClassroomCard onJoined={fetchAll} />
      </FadeIn>

      <FadeIn triggerKey="list" delay={80}>
        <Section title={count > 0 ? `Joined · ${count}` : "Joined"} icon="people-outline">
          {content}
        </Section>
      </FadeIn>
    </StudentScreen>
  );
}
