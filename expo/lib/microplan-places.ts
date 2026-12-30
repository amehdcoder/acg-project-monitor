// The facilities and settlements the national GRID3 lists hold for a ward, offered in the Geospatial Microplanning
// form as the web form offers them. A ward's list is kept on the phone once seen, so it is there without signal;
// a ward never opened with a connection has none, and the names are typed.
import { useCallback, useMemo, useRef, useState } from "react";

import { getMicroplanWardPlaces, type GetMicroplanWardPlacesOutput } from "./api.gen";
import type { FormQuestion } from "./forms/logic";
import type { Responses } from "./forms/skipLogic";
import { readJson, writeJson } from "./storage";
import { withTimeout } from "./timeout";

export type WardPlaces = GetMicroplanWardPlacesOutput;

/** Something to pick for a typed answer; `lat` and `lng` when the list knows where it is. */
export interface Suggestion {
  label: string;
  value: string;
  lat?: number | null | undefined;
  lng?: number | null | undefined;
}

/** What a form's screen is given to offer lists that depend on the answers. */
export interface FormAssist {
  /** Told the answers whenever they change, to fetch what they call for. */
  watch: (answers: Responses) => void;
  /** The list for a question, or null when there is none to offer. */
  options: (question: FormQuestion) => Suggestion[] | null;
}

const keyOf = (ward: string) => `microplan:places:${ward}`;

/** "State|LGA|Ward", as the form keeps the ward, in its three names. */
export function wardNames(ward: unknown): { state: string; lga: string; ward: string } | null {
  if (typeof ward !== "string") return null;
  const [state, lga, name, ...rest] = ward.split("|");
  return state && lga && name && rest.length === 0 ? { state, lga, ward: name } : null;
}

export const toSuggestions = (places: WardPlaces["facilities"] | undefined): Suggestion[] => (places ?? []).map((place) => ({ label: place.name, value: place.name, lat: place.lat, lng: place.lng }));

/** Lists for the Geospatial Microplanning form: the chosen ward's facilities and settlements. */
export function useMicroplanAssist(enabled: boolean): FormAssist | undefined {
  const [held, setHeld] = useState<{ ward: string; places: WardPlaces } | null>(null);
  const asked = useRef<string | null>(null);

  const watch = useCallback(
    (answers: Responses) => {
      const ward = answers["ward"];
      const names = wardNames(ward);
      if (!enabled) return;
      // A list belongs to one ward: with another ward answered, or none, it is never offered.
      if (!names || typeof ward !== "string") {
        asked.current = null;
        setHeld((now) => (now ? null : now));
        return;
      }
      setHeld((now) => (now && now.ward !== ward ? null : now));
      if (asked.current === ward) return;
      asked.current = ward;
      const show = (places: WardPlaces | null) => {
        if (places && asked.current === ward) setHeld({ ward, places });
      };
      void (async () => {
        // What the phone already holds shows at once; a fresh copy replaces it when there is a connection.
        show(await readJson<WardPlaces>(keyOf(ward)));
        try {
          const fresh = await withTimeout(getMicroplanWardPlaces(names), 20_000);
          if (fresh.facilities.length || fresh.settlements.length) {
            show(fresh);
            await writeJson(keyOf(ward), fresh);
          }
        } catch {
          // No connection, or the lists could not be read: the names are typed.
          if (asked.current === ward) asked.current = null;
        }
      })();
    },
    [enabled],
  );

  return useMemo(() => {
    if (!enabled) return undefined;
    const facilities = toSuggestions(held?.places.facilities);
    const settlements = toSuggestions(held?.places.settlements);
    return { watch, options: (question) => (question.suggest === "flhf" ? facilities : question.suggest === "settlement" ? settlements : null) };
  }, [enabled, held, watch]);
}
