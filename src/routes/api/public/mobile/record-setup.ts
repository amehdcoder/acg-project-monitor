import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MobileComponent, MobileSection, MobileStatusOption } from "@/lib/api-schemas/mobile";
import { RecordsAccess } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess, loadRecordsSetup } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/record-setup")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getRecordsSetup",
        summary: "How Beneficiary Records is set up for one project: registration sections, programme areas and statuses",
        input: z.object({ projectId: z.uuid() }),
        output: z.object({
          moduleId: z.uuid(),
          projectId: z.uuid(),
          title: z.string(),
          statuses: z.array(MobileStatusOption),
          serviceStatuses: z.array(MobileStatusOption),
          components: z.array(MobileComponent),
          sections: z.array(MobileSection),
          /** What this person may see and record here. Absent from older servers, where everything was offered. */
          access: RecordsAccess.optional(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const [setup, facts] = await Promise.all([loadRecordsSetup(supabase, input.projectId), loadRecordsAccess(supabase, userId, input.projectId)]);
          const allowed = facts.components;
          return {
            ...setup,
            // A member limited to some programme areas records services for those only.
            components: allowed ? setup.components.filter((component) => allowed.includes(component.key)) : setup.components,
            access: facts.access,
          };
        },
      }),
    ),
  },
});
