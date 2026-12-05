// Postgres-changes subscription helper for Supabase Realtime.
//
// - Realtime enforces RLS, so the socket must carry the user's JWT; otherwise
//   the server silently delivers nothing.
// - A unique topic per subscription avoids reusing a channel that is still
//   closing (e.g. React dev double-mount), which would drop events.
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

export type TableChange = {
  table: string;
  event: "INSERT" | "UPDATE" | "DELETE" | "*";
  filter?: string;
};

export function subscribeToChanges(
  name: string,
  changes: TableChange[],
  onChange: () => void,
  onStatus?: (status: string) => void,
): () => void {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  void (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) await supabase.realtime.setAuth(token);
    if (cancelled) return;

    const topic = `${name}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    let next = supabase.channel(topic);

    for (const change of changes) {
      next = next.on(
        "postgres_changes",
        {
          event: change.event,
          schema: "public",
          table: change.table,
          ...(change.filter ? { filter: change.filter } : {}),
        },
        () => onChange(),
      );
    }

    channel = next.subscribe((status) => onStatus?.(status));
  })();

  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
