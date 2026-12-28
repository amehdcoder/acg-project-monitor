import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { decodeJpeg, PHOTO_BUCKET, photoPath } from "@/lib/api-schemas/mobile-photos";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/photos/")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "uploadRecordPhoto",
        summary: "Keep one picture for a registration or a potential case once the record itself has been sent; sending the same picture again is safe",
        input: z.object({
          projectId: z.uuid(),
          /** The id of the registration or the potential case the picture belongs to. */
          recordId: z.uuid(),
          /** Made on the phone when the picture is taken, so a retry never stores it twice. */
          photoId: z.uuid(),
          /** A JPEG image, base64 encoded. */
          image: z.string().min(8).max(960_000),
        }),
        output: z.object({ path: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.register && !facts.access.caseSearch) {
            throw apiError(403, "Your account is not set up to attach pictures on this project");
          }
          const decoded = decodeJpeg(input.image);
          if ("problem" in decoded) throw apiError(400, decoded.problem);
          const path = photoPath(input.projectId, input.recordId, input.photoId);
          // Stored as the caller, so the storage rules for this project decide, exactly as for the web app.
          const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, decoded.bytes, { contentType: "image/jpeg", upsert: false });
          if (error) {
            const status = String((error as { statusCode?: unknown; status?: unknown }).statusCode ?? (error as { status?: unknown }).status ?? "");
            // The same picture sent again after a lost reply is already there.
            if (status === "409" || /already exists|duplicate/i.test(error.message)) return { path };
            if (status === "403" || /row-level security|not authorized|unauthorized/i.test(error.message)) {
              throw apiError(403, "Your account cannot store pictures on this project");
            }
            throw error;
          }
          return { path };
        },
      }),
    ),
  },
});
