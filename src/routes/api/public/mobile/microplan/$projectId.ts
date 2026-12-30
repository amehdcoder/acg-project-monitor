import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { MicroplanForm, microplanFormBody, scopedPlaces } from "@/lib/api-schemas/mobile-microplan";
import { microplanProjects } from "@/lib/api-schemas/mobile-microplan.server";
import { NIGERIA_ADMIN_DATA } from "@/lib/nigeriaAdminData";

export const Route = createFileRoute("/api/public/mobile/microplan/$projectId")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMicroplanForm",
        summary: "The Geospatial Microplanning form for one project, with the places the project works in",
        input: z.object({ projectId: z.uuid() }),
        output: MicroplanForm,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const project = (await microplanProjects(supabase, userId)).find((item) => item.id === input.projectId);
          if (!project) throw apiError(404, "Form not found");
          return {
            projectId: project.id,
            projectName: project.name,
            ...microplanFormBody(),
            updatedAt: project.updatedAt,
            places: scopedPlaces(NIGERIA_ADMIN_DATA, project.scope),
          };
        },
      }),
    ),
  },
});
