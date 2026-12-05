// Notification operations. RLS limits every query to the signed-in user's
// own notifications; notifications are created only by database triggers.
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

import type { AppNotification } from "@/types/notification.types";

const COLUMNS =
  "id, recipient_id, type, title, body, classroom_id, is_read, created_at";

const PAGE_SIZE = 20;

export const notificationService = {
  async listNotifications(): Promise<AppNotification[]> {
    const { data, error } = await supabase
      .from("notifications")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE);

    if (error) throw new Error(error.message || "Unable to load notifications.");
    return (data ?? []) as AppNotification[];
  },

  async markRead(id: string): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);

    if (error) throw new Error(error.message || "Unable to update notification.");
  },

  async markAllRead(): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("is_read", false);

    if (error) throw new Error(error.message || "Unable to update notifications.");
  },

  // Live inserts for this user via Supabase Realtime. Returns an unsubscribe function.
  //
  // - Realtime enforces RLS, so the socket must carry the user's JWT (not the
  //   publishable key); otherwise the server silently delivers nothing.
  // - A unique topic per subscription avoids reusing a channel that is still
  //   closing (e.g. React dev double-mount), which would also drop events.
  subscribe(
    userId: string,
    onInsert: (notification: AppNotification) => void,
    onStatus?: (status: string) => void,
  ) {
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    void (async () => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) await supabase.realtime.setAuth(token);
      if (cancelled) return;

      const topic = `notifications:${userId}:${Date.now()}:${Math.random()
        .toString(36)
        .slice(2)}`;

      channel = supabase
        .channel(topic)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `recipient_id=eq.${userId}`,
          },
          (payload) => onInsert(payload.new as AppNotification),
        )
        .subscribe((status) => onStatus?.(status));
    })();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  },
};
