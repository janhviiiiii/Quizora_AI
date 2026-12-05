// Classroom interfaces (match public.classrooms / classroom RPCs)
export interface Classroom {
  id: string;
  teacher_id: string;
  name: string;
  subject: string | null;
  batch: string | null;
  join_code: string;
  created_at: string;
}

// Teacher list row with enrolled student count.
export interface ClassroomSummary extends Classroom {
  student_count: number;
}

// Teacher's view of an enrolled student (no email or other personal data).
export interface ClassroomStudent {
  student_id: string;
  full_name: string;
  joined_at: string;
}

// Student's view of a joined classroom.
export interface StudentClassroom {
  id: string;
  name: string;
  subject: string | null;
  batch: string | null;
  teacher_name: string;
  joined_at: string;
}

export interface ClassroomInput {
  name: string;
  subject: string;
  batch: string;
}
