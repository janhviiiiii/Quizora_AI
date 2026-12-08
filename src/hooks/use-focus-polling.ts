// Re-runs `callback` every `intervalMs` while the screen is focused, so lists
// reflect changes made by other users (e.g. a student leaving a classroom).
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

export const DEFAULT_POLL_MS = 15_000;

export function useFocusPolling(
  callback: () => unknown,
  intervalMs: number = DEFAULT_POLL_MS,
) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useFocusEffect(
    useCallback(() => {
      const id = setInterval(() => {
        void callbackRef.current();
      }, intervalMs);
      return () => clearInterval(id);
    }, [intervalMs]),
  );
}
