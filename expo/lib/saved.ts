// Reads that keep working without signal: the last good answer is saved on the phone and shown at once,
// then replaced by a fresh one when the network answers. While the app is open and online the lists on screen are
// read again quietly (`refreshSaved`): nothing spins, and the screen and the saved copy change only when the
// server's answer is different from what the phone already holds.
import { useCallback, useEffect, useRef, useState } from "react";

import { fingerprint, isNew, sharedReads } from "./saved-core";
import { readJson, storageAccount, writeJson } from "./storage";

const read = sharedReads();
/** Every list on an open screen, as a quiet read that resolves false when the server gave no answer. */
const live = new Set<() => Promise<boolean>>();
let checking: Promise<boolean> | null = null;

/** Reads every list on screen again without showing it. Resolves false when any of them got no answer. */
export function refreshSaved(): Promise<boolean> {
  checking ??= Promise.all([...live].map((check) => check().catch(() => false)))
    .then((answers) => answers.every(Boolean))
    .finally(() => {
      checking = null;
    });
  return checking;
}

/** Joins a screen's own loading (a list it keeps itself) to the quiet reads. Give a stable function. */
export function useLive(check: (() => Promise<boolean>) | null) {
  useEffect(() => {
    if (!check) return;
    live.add(check);
    return () => {
      live.delete(check);
    };
  }, [check]);
}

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

export function useSaved<T>(key: string | null, load: () => Promise<T>, options: { live?: boolean } = {}): Saved<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const turn = useRef(0);
  // What is on screen, as text: a fresh answer that reads the same is not shown or stored again.
  const held = useRef<string | null>(null);

  const run = useCallback(
    async (showSaved: boolean): Promise<boolean> => {
      if (!key) return true;
      const mine = ++turn.current;
      let shown = false;
      if (showSaved) {
        const saved = await readJson<T>(`saved:${key}`);
        if (mine !== turn.current) return true;
        if (saved !== null) {
          held.current = fingerprint(saved);
          setData(saved);
          setLoading(false);
          shown = true;
        }
      }
      try {
        const fresh = await read(`${storageAccount()}:${key}`, () => loadRef.current());
        if (mine !== turn.current) return true;
        const text = fingerprint(fresh);
        if (isNew(held.current, text)) {
          held.current = text;
          setData(fresh);
          void writeJson(`saved:${key}`, fresh);
        }
        setOffline(false);
        setFailed(false);
        return true;
      } catch {
        if (mine !== turn.current) return true;
        setOffline(true);
        setFailed((was) => (showSaved ? !shown : was));
        return false;
      } finally {
        if (mine === turn.current) setLoading(false);
      }
    },
    [key],
  );

  useEffect(() => {
    held.current = null;
    setData(null);
    setLoading(true);
    setFailed(false);
    void run(true);
  }, [run]);

  // A list that changes on the server is read again quietly while its screen is open.
  const quiet = useCallback(() => run(false), [run]);
  useLive(key && options.live !== false ? quiet : null);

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
