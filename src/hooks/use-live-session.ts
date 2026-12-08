// Authoritative live session state for teacher and student screens.
//
// - State always comes from the server (get_live_session_state RPC).
// - Updates arrive over WebSockets (Supabase Realtime Broadcast, private
//   channel live:<session_id>) pushed by database triggers:
//     "session"     -> refetch the session state
//     "participant" -> one leaderboard row, merged locally (no request)
// - Refetches are coalesced into at most one in-flight request plus one
//   follow-up.
// - Safety refresh: every 30 s while the WebSocket is connected, every 4 s
//   if it is not; also right after the deadline, so the server can finalize.
// - The countdown uses the server clock (server_now offset) and the common
//   server deadline (ends_at); the server alone decides if a save is on time.
import { useCallback, useEffect, useRef, useState } from "react";

import { isParticipantUpdate } from "@/lib/live-leaderboard";
import { subscribeToBroadcast } from "@/lib/realtime";
import { sessionService } from "@/services/session.service";
import type { LiveParticipantUpdate, LiveSessionState } from "@/types/session.types";

const POLL_MS = 4_000; // fallback while the WebSocket is down
const LIVE_SAFETY_MS = 30_000; // safety refresh while the WebSocket is up
const TEACHER_EXTRAS_MS = 3_000; // teacher: batch participant-list refreshes
const TICK_MS = 500;

export function useLiveSession(
  sessionId: string | undefined,
  options: {
    asTeacher: boolean;
    onRefresh?: () => Promise<unknown>;
    // Called with each pushed leaderboard row.
    onParticipant?: (update: LiveParticipantUpdate) => void;
  },
) {
  const { asTeacher } = options;
  const onParticipantRef = useRef(options.onParticipant);
  useEffect(() => {
    onParticipantRef.current = options.onParticipant;
  }, [options.onParticipant]);
  const subscribedRef = useRef(false);
  const lastRefreshRef = useRef(0);
  const [state, setState] = useState<LiveSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(0);

  const onRefreshRef = useRef(options.onRefresh);
  useEffect(() => {
    onRefreshRef.current = options.onRefresh;
  }, [options.onRefresh]);

  const statusRef = useRef<string | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const pendingRef = useRef(false);

  const fetchOnce = useCallback((): Promise<void> => {
    if (!sessionId) return Promise.resolve();
    const requestedAt = Date.now();
    lastRefreshRef.current = requestedAt;
    return Promise.all([sessionService.getState(sessionId), onRefreshRef.current?.()])
      .then(([next]) => {
        const receivedAt = Date.now();
        // Server time minus local time, corrected for half the round trip.
        setClockOffset(
          new Date(next.server_now).getTime() - (requestedAt + receivedAt) / 2,
        );
        statusRef.current = next.status;
        setState(next);
        setError("");
        setConnected(true);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to load the session.");
        setConnected(false);
      })
      .finally(() => setLoading(false));
  }, [sessionId]);

  // Coalesced refresh: concurrent calls share one request + one follow-up.
  const refresh = useCallback((): Promise<void> => {
    if (inFlightRef.current) {
      pendingRef.current = true;
      return inFlightRef.current;
    }
    const run = (): Promise<void> =>
      fetchOnce().then(() => {
        if (pendingRef.current) {
          pendingRef.current = false;
          return run();
        }
      });
    const promise = run().finally(() => {
      inFlightRef.current = null;
    });
    inFlightRef.current = promise;
    return promise;
  }, [fetchOnce]);

  useEffect(() => {
    if (!sessionId) return;

    void refresh();

    // Teacher: the participant list also changes; batch those refetches.
    let extrasTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleTeacherRefresh = () => {
      if (extrasTimer) return;
      extrasTimer = setTimeout(() => {
        extrasTimer = null;
        void refresh();
      }, TEACHER_EXTRAS_MS);
    };

    const unsubscribe = subscribeToBroadcast(
      `live:${sessionId}`,
      {
        session: () => {
          void refresh();
        },
        participant: (payload) => {
          if (isParticipantUpdate(payload)) onParticipantRef.current?.(payload);
          if (asTeacher) scheduleTeacherRefresh();
        },
      },
      (status) => {
        subscribedRef.current = status === "SUBSCRIBED";
        // Catch up on anything missed while disconnected.
        if (status === "SUBSCRIBED") void refresh();
      },
    );

    const pollId = setInterval(() => {
      const status = statusRef.current;
      if (status === "completed" || status === "cancelled") return;
      const every = subscribedRef.current ? LIVE_SAFETY_MS : POLL_MS;
      if (Date.now() - lastRefreshRef.current >= every) void refresh();
    }, POLL_MS);

    const tickId = setInterval(() => setNow(Date.now()), TICK_MS);

    return () => {
      unsubscribe();
      subscribedRef.current = false;
      if (extrasTimer) clearTimeout(extrasTimer);
      clearInterval(pollId);
      clearInterval(tickId);
    };
  }, [sessionId, asTeacher, refresh]);

  const deadline = state?.ends_at ? new Date(state.ends_at).getTime() : null;
  const remainingSeconds =
    deadline !== null
      ? Math.max(0, Math.ceil((deadline - (now + clockOffset)) / 1000))
      : 0;
  const timeUp = state?.status === "active" && deadline !== null && remainingSeconds === 0;

  // At the deadline, ask the server once more so it finalizes the session;
  // the resulting "session" push then updates every other screen.
  useEffect(() => {
    if (!timeUp) return;
    const timer = setTimeout(() => void refresh(), 1_500);
    return () => clearTimeout(timer);
  }, [timeUp, refresh]);

  return { state, loading, error, connected, refresh, remainingSeconds, timeUp };
}
