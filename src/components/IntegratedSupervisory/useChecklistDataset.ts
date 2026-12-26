import { useEffect, useRef, useState } from "react";
import { buildChecklistDataset, type ChecklistDataset } from "./checklistSchema";

const EMPTY_RESULTS: any[] = [];
const datasetCache = new WeakMap<any[], ChecklistDataset>();

interface DatasetState {
  input: any[] | null;
  dataset: ChecklistDataset | null;
  error: string | null;
  preparing: boolean;
}

/**
 * Flatten submissions in a Web Worker and retain the last completed dataset
 * while a delta update is prepared. Repeated mounts reuse the normalized data.
 */
export function useChecklistDataset(rawResults?: any[] | null) {
  const input = rawResults ?? EMPTY_RESULTS;
  const [state, setState] = useState<DatasetState>({ input: null, dataset: null, error: null, preparing: true });
  const lastDataset = useRef<ChecklistDataset | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let worker: Worker | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    let fallbackStarted = false;
    const stopWorker = () => {
      if (watchdog) clearTimeout(watchdog);
      if (worker) { worker.onmessage = null; worker.onerror = null; worker.terminate(); }
    };

    const cached = datasetCache.get(input);
    if (cached) {
      lastDataset.current = cached;
      setState({ input, dataset: cached, error: null, preparing: false });
      return;
    }
    if (!input.length) {
      const empty = { parents: [], respondents: [] };
      datasetCache.set(input, empty);
      lastDataset.current = empty;
      setState({ input, dataset: empty, error: null, preparing: false });
      return;
    }

    setState((current) => ({ input, dataset: current.dataset, error: null, preparing: true }));
    const complete = (dataset: ChecklistDataset) => {
      if (cancelled || settled) return;
      settled = true;
      stopWorker();
      datasetCache.set(input, dataset);
      lastDataset.current = dataset;
      setState({ input, dataset, error: null, preparing: false });
    };
    const fail = (message: string) => {
      if (!cancelled && !settled) {
        settled = true;
        stopWorker();
        setState((current) => ({ input, dataset: current.dataset, error: message, preparing: false }));
      }
    };
    const fallback = () => {
      if (cancelled || settled || fallbackStarted) return;
      fallbackStarted = true;
      stopWorker();
      const combined: ChecklistDataset = { parents: [], respondents: [] };
      let offset = 0;
      const step = () => {
        if (cancelled) return;
        try {
          const part = buildChecklistDataset(input.slice(offset, offset + 50));
          for (const row of part.parents) combined.parents.push(row);
          for (const row of part.respondents) combined.respondents.push(row);
          offset += 50;
          if (offset < input.length) fallbackTimer = setTimeout(step, 0);
          else complete(combined);
        } catch (error) { fail(error instanceof Error ? error.message : "Unable to prepare checklist data"); }
      };
      fallbackTimer = setTimeout(step, 0);
    };

    try {
      worker = new Worker(new URL("./checklistDataset.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ dataset?: ChecklistDataset | undefined; error?: string | undefined }>) => {
        if (Array.isArray(event.data?.dataset?.parents) && Array.isArray(event.data?.dataset?.respondents)) complete(event.data.dataset);
        else fallback();
      };
      worker.onerror = (event) => { event.preventDefault(); fallback(); };
      watchdog = setTimeout(fallback, 45000);
      worker.postMessage(input);
    } catch {
      fallback();
    }

    return () => {
      cancelled = true;
      stopWorker();
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [input, attempt]);

  const current = state.input === input ? state.dataset : datasetCache.get(input) ?? lastDataset.current;
  return {
    dataset: current,
    loading: state.input !== input || state.preparing,
    error: state.input === input ? state.error : null,
    retry: () => setAttempt(value => value + 1),
  };
}
