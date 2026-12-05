// Loads the signed-in user's notifications and keeps them live.
// Primary: Supabase Realtime (instant). Fallback: refresh every 20 seconds,
// so notifications still arrive if the realtime connection drops.
import { useCallback, useEffect, useRef, useState } from "react";

import { notificationService } from "@/services/notification.service";
import type { AppNotification } from "@/types/notification.types";

const FALLBACK_POLL_MS = 20_000;

export function useNotifications(
  userId: string | undefined,
  onNew?: (notification: AppNotification) => void,
) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);

  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  }, [onNew]);

  // Ids already seen, so a polled refresh can announce genuinely new items.
  const seenIds = useRef<Set<string> | null>(null);

  const announce = useCallback((list: AppNotification[]) => {
    if (seenIds.current === null) {
      // First load: remember existing items without announcing them.
      seenIds.current = new Set(list.map((n) => n.id));
      return;
    }
    for (const n of list) {
      if (!seenIds.current.has(n.id)) {
        seenIds.current.add(n.id);
        if (!n.is_read) onNewRef.current?.(n);
      }
    }
  }, []);

  // State updates happen only in async callbacks.
  const refresh = useCallback(
    () =>
      notificationService
        .listNotifications()
        .then((list) => {
          announce([...list].reverse());
          setNotifications(list);
          setError("");
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : "Unable to load notifications.");
        })
        .finally(() => setLoading(false)),
    [announce],
  );

  useEffect(() => {
    if (!userId) return;

    seenIds.current = null;
    void refresh();

    const unsubscribe = notificationService.subscribe(
      userId,
      (notification) => {
        announce([notification]);
        setNotifications((previous) =>
          previous.some((n) => n.id === notification.id)
            ? previous
            : [notification, ...previous],
        );
      },
      (status) => setLive(status === "SUBSCRIBED"),
    );

    const pollId = setInterval(() => {
      void refresh();
    }, FALLBACK_POLL_MS);

    return () => {
      unsubscribe();
      clearInterval(pollId);
    };
  }, [userId, refresh, announce]);

  const markRead = useCallback(async (id: string) => {
    setNotifications((previous) =>
      previous.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
    );
    try {
      await notificationService.markRead(id);
    } catch {
      // Keep the optimistic state; the next refresh restores the server state.
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications((previous) => previous.map((n) => ({ ...n, is_read: true })));
    try {
      await notificationService.markAllRead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update notifications.");
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return {
    notifications,
    unreadCount,
    loading,
    error,
    live,
    refresh,
    markRead,
    markAllRead,
  };
}

// "just now", "5 min ago", "3 h ago", "2 d ago", or a date.
export function formatTimeAgo(value: string) {
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} d ago`;
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
