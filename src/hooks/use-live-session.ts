// Authoritative live session state for teacher and student screens.
//
// - State always comes from the server (get_live_session_state RPC).
// - Realtime change signals trigger a refetch; bursts are coalesced into
//   at most one in-flight request plus one follow-up.
// - A 4 s refetch keeps clients correct after Realtime reconnects/drops and
//   lets the server lazily finalize an expired assessment.
// - The countdown uses the server clock (server_now offset) and the common
//   server deadline (ends_at); the server alone decides if a save is on time.
import { useCallback, useEffect, useRef, useState } from "react";

import { subscribeToChanges, type TableChange } from "@/lib/realtime";
import { sessionService } from "@/services/session.service";
import type { LiveSessionState } from "@/types/session.types";

const POLL_MS = 4_000;
const TICK_MS = 500;

export function useLiveSession(
  sessionId: string | undefined,
  options: { asTeacher: boolean; onRefresh?: () => Promise<unknown> },
) {
  const { asTeacher } = options;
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

    const changes: TableChange[] = [
      { table: "quiz_sessions", event: "UPDATE", filter: `id=eq.${sessionId}` },
    ];
    if (asTeacher) {
      changes.push({
        table: "session_participants",
        event: "*",
        filter: `session_id=eq.${sessionId}`,
      });
    }

    const unsubscribe = subscribeToChanges(
      `live:${sessionId}`,
      changes,
      () => {
        void refresh();
      },
      (status) => {
        if (status === "SUBSCRIBED") {
          // Catch up on anything missed while disconnected.
          void refresh();
        }
      },
    );

    const pollId = setInterval(() => {
      const status = statusRef.current;
      if (status === "completed" || status === "cancelled") return;
      void refresh();
    }, POLL_MS);

    const tickId = setInterval(() => setNow(Date.now()), TICK_MS);

    return () => {
      unsubscribe();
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

  return { state, loading, error, connected, refresh, remainingSeconds, timeUp };
}
