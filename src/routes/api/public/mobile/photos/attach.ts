import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { MAX_CASE_PHOTOS, photoBelongsTo } from "@/lib/api-schemas/mobile-photos";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/photos/attach")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "attachRecordPhotos",
        summary: "Name the stored pictures on the registration or potential case they were taken for; sending the same again is safe",
        input: z.object({
          projectId: z.uuid(),
          recordId: z.uuid(),
          kind: z.enum(["beneficiary", "casesearch"]),
          /** Where `uploadRecordPhoto` stored them, in order: one for a registration, up to two for a potential case. */
          paths: z.array(z.string().max(300)).min(1).max(MAX_CASE_PHOTOS),
        }),
        output: z.object({ attached: z.number().int() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (input.kind === "beneficiary" ? !facts.access.register : !facts.access.caseSearch) {
            throw apiError(403, "Your account is not set up to attach pictures on this project");
          }
          if (input.kind === "beneficiary" && input.paths.length !== 1) throw apiError(400, "A registration carries one photograph");
          if (input.paths.some((path) => !photoBelongsTo(path, input.projectId, input.recordId))) {
            throw apiError(400, "A picture does not belong to this record");
          }
          // The one privileged step: the database checks that this person created the record and stored these
          // very pictures, then names them on it. A plain update would need edit rights a registrar may not have.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.rpc("attach_record_photos", { _uid: userId, _kind: input.kind, _record: input.recordId, _paths: input.paths } as never);
          if (error) {
            if (error.code === "42501") throw apiError(403, "Only the person who created this record can attach its pictures");
            if (error.code === "P0002") throw apiError(404, "The record was not found");
            if (error.code === "22023") throw apiError(400, error.message);
            throw error;
          }
          return { attached: input.paths.length };
        },
      }),
    ),
  },
});
