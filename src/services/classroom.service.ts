// Classroom database operations. Role and ownership checks are enforced
// server-side by RLS policies and the classroom RPC functions.
import { supabase } from "@/lib/supabase";

import type {
  Classroom,
  ClassroomInput,
  ClassroomStudent,
  ClassroomSummary,
  StudentClassroom,
} from "@/types/classroom.types";

const CLASSROOM_COLUMNS =
  "id, teacher_id, name, subject, batch, join_code, created_at";

export const CLASSROOM_LIMITS = { name: 100, subject: 100, batch: 100 } as const;

// Must match the database join_code CHECK constraint.
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

type DbError = { code?: string; message?: string } | null;

function toError(error: DbError, fallback: string): Error {
  switch (error?.code) {
    case "42501":
      return new Error(error.message || "You do not have permission to do this.");
    case "P0002":
    case "22023":
    case "23505":
      return new Error(error.message || fallback);
    case "PGRST202":
    case "42P01":
      return new Error(
        "Classroom database is not set up yet. Please run the Supabase migrations.",
      );
    default:
      return new Error(error?.message || fallback);
  }
}

// Uppercase and strip spaces/dashes, e.g. " ab-c 234 " -> "ABC234".
export function normalizeClassroomCode(code: string) {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

export function validateClassroomCode(code: string): string | null {
  const normalized = normalizeClassroomCode(code);
  if (!normalized) return "Please enter a classroom code.";
  if (!CODE_PATTERN.test(normalized))
    return "Classroom codes have 6 letters or numbers, e.g. JAVA26.";
  return null;
}

export function validateClassroomInput(input: ClassroomInput): string | null {
  const name = input.name.trim();
  if (!name) return "Please enter a classroom name.";
  if (name.length > CLASSROOM_LIMITS.name)
    return `Name cannot exceed ${CLASSROOM_LIMITS.name} characters.`;
  if (input.subject.trim().length > CLASSROOM_LIMITS.subject)
    return `Subject cannot exceed ${CLASSROOM_LIMITS.subject} characters.`;
  if (input.batch.trim().length > CLASSROOM_LIMITS.batch)
    return `Batch cannot exceed ${CLASSROOM_LIMITS.batch} characters.`;
  return null;
}

const optional = (value: string) => value.trim() || null;

export const classroomService = {
  // ---------- Teacher ----------

  async listClassrooms(): Promise<ClassroomSummary[]> {
    const { data, error } = await supabase
      .from("classrooms")
      .select(`${CLASSROOM_COLUMNS}, classroom_members(count)`)
      .order("created_at", { ascending: false });

    if (error) throw toError(error, "Unable to load classrooms.");

    return (data ?? []).map(({ classroom_members, ...classroom }) => ({
      ...(classroom as Classroom),
      student_count:
        (classroom_members as { count: number }[] | null)?.[0]?.count ?? 0,
    }));
  },

  // Distinct students across all of the teacher's classrooms (RLS-scoped).
  async countUniqueStudents(): Promise<number> {
    const { data, error } = await supabase
      .from("classroom_members")
      .select("student_id");

    if (error) throw toError(error, "Unable to load students.");
    return new Set((data ?? []).map((row) => row.student_id as string)).size;
  },

  async getClassroom(id: string): Promise<Classroom> {
    const { data, error } = await supabase
      .from("classrooms")
      .select(CLASSROOM_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (error) throw toError(error, "Unable to load the classroom.");
    if (!data) throw new Error("Classroom not found.");
    return data as Classroom;
  },

  async createClassroom(input: ClassroomInput): Promise<Classroom> {
    const { data, error } = await supabase.rpc("create_classroom", {
      p_name: input.name.trim(),
      p_subject: optional(input.subject),
      p_batch: optional(input.batch),
    });

    if (error) throw toError(error, "Unable to create the classroom.");
    return data as Classroom;
  },

  async updateClassroom(id: string, input: ClassroomInput): Promise<void> {
    const { data, error } = await supabase
      .from("classrooms")
      .update({
        name: input.name.trim(),
        subject: optional(input.subject),
        batch: optional(input.batch),
      })
      .eq("id", id)
      .select("id");

    if (error) throw toError(error, "Unable to update the classroom.");
    if (!data || data.length === 0) throw new Error("Classroom not found.");
  },

  // RLS only allows deleting classrooms with no enrolled students.
  async deleteClassroom(id: string): Promise<void> {
    const { data, error } = await supabase
      .from("classrooms")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw toError(error, "Unable to delete the classroom.");
    if (!data || data.length === 0)
      throw new Error("Only empty classrooms can be deleted. Remove all students first.");
  },

  async getClassroomStudents(classroomId: string): Promise<ClassroomStudent[]> {
    const { data, error } = await supabase.rpc("get_classroom_students", {
      p_classroom_id: classroomId,
    });

    if (error) throw toError(error, "Unable to load students.");
    return (data ?? []) as ClassroomStudent[];
  },

  async removeStudent(classroomId: string, studentId: string): Promise<void> {
    const { data, error } = await supabase
      .from("classroom_members")
      .delete()
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId)
      .select("student_id");

    if (error) throw toError(error, "Unable to remove the student.");
    if (!data || data.length === 0) throw new Error("Student not found in this classroom.");
  },

  // Removes every student in one statement (all or nothing). RLS limits this
  // to classrooms owned by the signed-in teacher. Returns the number removed.
  async removeAllStudents(classroomId: string): Promise<number> {
    const { data, error } = await supabase
      .from("classroom_members")
      .delete()
      .eq("classroom_id", classroomId)
      .select("student_id");

    if (error) throw toError(error, "Unable to remove students.");
    return data?.length ?? 0;
  },

  // ---------- Student ----------

  async joinClassroom(code: string): Promise<string> {
    const { data, error } = await supabase.rpc("join_classroom", {
      p_code: normalizeClassroomCode(code),
    });

    if (error) throw toError(error, "Unable to join the classroom.");
    return data as string;
  },

  async getMyClassrooms(): Promise<StudentClassroom[]> {
    const { data, error } = await supabase.rpc("get_my_classrooms");

    if (error) throw toError(error, "Unable to load your classrooms.");
    return (data ?? []) as StudentClassroom[];
  },

  // RLS allows a student to delete only their own membership.
  async leaveClassroom(classroomId: string, studentId: string): Promise<void> {
    const { data, error } = await supabase
      .from("classroom_members")
      .delete()
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId)
      .select("classroom_id");

    if (error) throw toError(error, "Unable to leave the classroom.");
    if (!data || data.length === 0) throw new Error("You are not a member of this classroom.");
  },
};
