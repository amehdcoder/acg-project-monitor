import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { buildContinuousHeatModel, type ContinuousHeatEntry, type ContinuousHeatModel } from "@/lib/microplanning/continuousHeatmap";
import { loadNigeriaAdminBoundaries, type AdminCollection } from "@/lib/microplanning/nigeriaAdminBoundaries";

const EMPTY: ContinuousHeatModel<never> = { points: [], noGps: 0, outside: 0, unassigned: 0 };

/** Shared offline-cached boundaries and live scoped records for every heatmap. */
export function useContinuousHeatmap<T extends ContinuousHeatEntry>(entries: readonly T[], enabled = true) {
  const deferredEntries = useDeferredValue(entries);
  const [states, setStates] = useState<AdminCollection | null>(null);
  const [lgas, setLgas] = useState<AdminCollection | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setError(false);
    void loadNigeriaAdminBoundaries().then((data) => {
      if (live) {
        setLgas(data.lgas);
        setStates(data.states);
      }
    }).catch(() => {
      if (live) setError(true);
    });
    return () => { live = false; };
  }, [enabled]);

  const model = useMemo<ContinuousHeatModel<T>>(
    () => enabled && states && lgas
      ? buildContinuousHeatModel(deferredEntries, states.features, lgas.features)
      : EMPTY,
    [deferredEntries, enabled, states, lgas],
  );

  return { ...model, loading: enabled && (!states || !lgas) && !error, error };
}
