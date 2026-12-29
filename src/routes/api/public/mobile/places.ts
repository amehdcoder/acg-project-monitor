import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { NIGERIA_ADMIN_DATA } from "@/lib/nigeriaAdminData";

/** Raised when the registry below changes, so phones can tell their saved copy is older. */
const PLACES_VERSION = "inec-2026-12";

export const Route = createFileRoute("/api/public/mobile/places")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPlaces",
        summary: "The national State, LGA and Ward registry the web app uses, kept on the phone so place lists work without signal",
        output: z.object({
          version: z.string(),
          /** State → LGA → wards. */
          states: z.record(z.string(), z.record(z.string(), z.array(z.string()))),
        }),
        // The national registry is public knowledge; a phone joined to a project without an account reads it too.
        public: true,
        handler: async ({ supabase, userId }) => {
          if (userId) await requireActiveAccount(supabase, userId);
          return { version: PLACES_VERSION, states: NIGERIA_ADMIN_DATA };
        },
      }),
    ),
  },
});
