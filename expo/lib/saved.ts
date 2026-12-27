// Reads that keep working without signal: the last good answer is saved on the phone and shown at once,
// then replaced by a fresh one when the network answers.
import { useCallback, useEffect, useRef, useState } from "react";

import { readJson, writeJson } from "./storage";

export interface Saved<T> {
  data: T | null;
  /** True until the first answer, saved or fresh, is on screen. */
  loading: boolean;
  /** True when the screen shows a saved copy because the fresh read failed. */
  offline: boolean;
  /** True when there is nothing to show and the read failed. */
  failed: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

export function useSaved<T>(key: string | null, load: () => Promise<T>): Saved<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const turn = useRef(0);

  const run = useCallback(
    async (showSaved: boolean) => {
      if (!key) return;
      const mine = ++turn.current;
      let shown = false;
      if (showSaved) {
        const saved = await readJson<T>(`saved:${key}`);
        if (mine !== turn.current) return;
        if (saved !== null) {
          setData(saved);
          setLoading(false);
          shown = true;
        }
      }
      try {
        const fresh = await loadRef.current();
        if (mine !== turn.current) return;
        setData(fresh);
        setOffline(false);
        setFailed(false);
        void writeJson(`saved:${key}`, fresh);
      } catch {
        if (mine !== turn.current) return;
        setOffline(true);
        setFailed((was) => (showSaved ? !shown : was));
      } finally {
        if (mine === turn.current) setLoading(false);
      }
    },
    [key],
  );

  useEffect(() => {
    setData(null);
    setLoading(true);
    setFailed(false);
    void run(true);
  }, [run]);

  // Kept stable across answers: a screen that refreshes when it comes into view must not start again each time
  // a fresh answer arrives.
  const shown = useRef(data);
  shown.current = data;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await run(shown.current === null);
    setRefreshing(false);
  }, [run]);

  return { data, loading, offline, failed, refreshing, refresh };
}
