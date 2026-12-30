import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { MicroplanWardPlaces } from "@/lib/api-schemas/mobile-microplan";
import { wardPlaces } from "@/lib/api-schemas/mobile-microplan-places.server";

export const Route = createFileRoute("/api/public/mobile/microplan/places")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMicroplanWardPlaces",
        summary: "The facilities and settlements the national GRID3 lists hold for one ward, to pick from in the Geospatial Microplanning form",
        input: z.object({ state: z.string().trim().min(1).max(100), lga: z.string().trim().min(1).max(120), ward: z.string().trim().min(1).max(120) }),
        output: MicroplanWardPlaces,
        handler: async ({ input, supabase, userId, request }) => {
          // Public reference lists, but only for people who can use the app.
          await requireActiveAccount(supabase, userId);
          return await wardPlaces(new URL(request.url).origin, input.state, input.lga, input.ward);
        },
      }),
    ),
  },
});
