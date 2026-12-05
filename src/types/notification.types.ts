// Notification interfaces (match public.notifications)
export type NotificationType = "student_joined";

export interface AppNotification {
  id: string;
  recipient_id: string;
  type: NotificationType;
  title: string;
  body: string;
  classroom_id: string | null;
  is_read: boolean;
  created_at: string;
}
