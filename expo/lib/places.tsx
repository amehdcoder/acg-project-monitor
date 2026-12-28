// The national State, LGA and Ward registry on this phone: fetched once a connection allows and kept, so place
// lists open without signal afterwards.
import { createContext, useContext, type ReactNode } from "react";

import { getPlaces } from "./api.gen";
import type { Places } from "./places-core";
import { useSaved } from "./saved";

const PlacesContext = createContext<Places | null>(null);

export function PlacesProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  // The registry rarely changes and is large: it is read once each time the app opens, not on every quiet check.
  const saved = useSaved(enabled ? "places" : null, getPlaces, { live: false });
  return <PlacesContext.Provider value={saved.data?.states ?? null}>{children}</PlacesContext.Provider>;
}

/** Null until the registry has been saved on this phone; place questions are typed until then. */
export function usePlaces(): Places | null {
  return useContext(PlacesContext);
}
