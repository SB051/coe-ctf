"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Wall clock that ticks every `ms`; null during SSR so server and client markup match. */
export function useNow(ms = 1000): number | null {
  return useSyncExternalStore(
    (cb) => {
      const t = setInterval(cb, ms);
      return () => clearInterval(t);
    },
    () => Math.floor(Date.now() / ms) * ms,
    () => null,
  );
}

/**
 * Server data refreshed by polling (no websockets). Pauses while the tab is hidden and refreshes
 * as soon as it becomes visible again. Returns [data, reload].
 */
export function usePolling<T>(initial: T, load: () => Promise<T | null | undefined>, ms = 20_000) {
  const [data, setData] = useState(initial);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      const next = await loadRef.current().catch(() => null);
      if (next && !stopped) setData(next);
    };
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms]);
  const reload = async () => {
    const next = await loadRef.current().catch(() => null);
    if (next) setData(next);
  };
  return [data, reload] as const;
}
