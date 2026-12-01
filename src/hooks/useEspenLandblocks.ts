import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { buildEspenLandblockModel, type EspenLandblockEntry, type EspenLandblockModel } from "@/lib/microplanning/espenLandblocks";
import { loadNigeriaAdminBoundaries, type AdminCollection } from "@/lib/microplanning/nigeriaAdminBoundaries";

const EMPTY: EspenLandblockModel<never> = { blocks: [], noGps: 0, outside: 0 };

/** Shared, offline-cached State geometry and live scoped records for all ESPEN maps. */
export function useEspenLandblocks<T extends EspenLandblockEntry>(entries: readonly T[], enabled = true) {
  const deferredEntries = useDeferredValue(entries);
  const [states, setStates] = useState<AdminCollection | null>(null);
  const [lgas, setLgas] = useState<AdminCollection | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setError(false);
    void loadNigeriaAdminBoundaries().then((data) => {
      if (live) { setLgas(data.lgas); setStates(data.states); }
    }).catch(() => {
      if (live) setError(true);
    });
    return () => { live = false; };
  }, [enabled]);

  const model = useMemo<EspenLandblockModel<T>>(
    () => enabled && states ? buildEspenLandblockModel(deferredEntries, states.features, lgas?.features ?? []) : EMPTY,
    [deferredEntries, enabled, states, lgas],
  );

  return { ...model, loading: enabled && !states && !error, error };
}
