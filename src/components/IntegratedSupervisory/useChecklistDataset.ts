import { useEffect, useRef, useState } from "react";
import { buildChecklistDataset, type ChecklistDataset } from "./checklistSchema";

const EMPTY_RESULTS: any[] = [];
const datasetCache = new WeakMap<any[], ChecklistDataset>();

interface DatasetState {
  input: any[] | null;
  dataset: ChecklistDataset | null;
  error: string | null;
}

/**
 * Flatten submissions in a Web Worker and retain the last completed dataset
 * while a delta update is prepared. Repeated mounts reuse the normalized data.
 */
export function useChecklistDataset(rawResults?: any[] | null) {
  const input = rawResults ?? EMPTY_RESULTS;
  const [state, setState] = useState<DatasetState>({ input: null, dataset: null, error: null });
  const lastDataset = useRef<ChecklistDataset | null>(null);

  useEffect(() => {
    let cancelled = false;
    let worker: Worker | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const cached = datasetCache.get(input);
    if (cached) {
      lastDataset.current = cached;
      setState({ input, dataset: cached, error: null });
      return;
    }
    if (!input.length) {
      const empty = { parents: [], respondents: [] };
      datasetCache.set(input, empty);
      lastDataset.current = empty;
      setState({ input, dataset: empty, error: null });
      return;
    }

    setState((current) => ({ input, dataset: current.dataset, error: null }));
    const complete = (dataset: ChecklistDataset) => {
      if (cancelled) return;
      datasetCache.set(input, dataset);
      lastDataset.current = dataset;
      setState({ input, dataset, error: null });
    };
    const fail = (message: string) => {
      if (!cancelled) setState((current) => ({ input, dataset: current.dataset, error: message }));
    };
    const fallback = () => {
      fallbackTimer = setTimeout(() => {
        try { complete(buildChecklistDataset(input)); }
        catch (error) { fail(error instanceof Error ? error.message : "Unable to prepare checklist data"); }
      }, 0);
    };

    try {
      worker = new Worker(new URL("./checklistDataset.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ dataset?: ChecklistDataset; error?: string }>) => {
        if (event.data?.dataset) complete(event.data.dataset);
        else fail(event.data?.error || "Unable to prepare checklist data");
        worker?.terminate();
      };
      worker.onerror = () => { worker?.terminate(); fallback(); };
      worker.postMessage(input);
    } catch {
      fallback();
    }

    return () => {
      cancelled = true;
      worker?.terminate();
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [input]);

  const current = state.input === input ? state.dataset : datasetCache.get(input) ?? lastDataset.current;
  return {
    dataset: current,
    loading: state.input !== input || !state.dataset,
    error: state.input === input ? state.error : null,
  };
}
