// Supabase Realtime helper for live sessions.
//
// - Realtime enforces RLS, so the socket must carry the user's JWT; otherwise
//   the server silently delivers nothing.
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

// Private Broadcast channel (WebSocket push from the database).
// - The topic must match exactly what the database sends to, so an existing
//   channel with the same topic (e.g. React dev double-mount) is removed
//   first instead of being reused while it closes.
// - Private: the server checks RLS on realtime.messages before joining.
export function subscribeToBroadcast(
  topic: string,
  handlers: Record<string, (payload: unknown) => void>,
  onStatus?: (status: string) => void,
): () => void {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  void (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) await supabase.realtime.setAuth(token);

    const existing = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`);
    if (existing) await supabase.removeChannel(existing);
    if (cancelled) return;

    let next = supabase.channel(topic, { config: { private: true } });
    for (const [event, handler] of Object.entries(handlers)) {
      next = next.on("broadcast", { event }, (message) => handler(message.payload));
    }
    channel = next.subscribe((status) => onStatus?.(status));
  })();

  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
