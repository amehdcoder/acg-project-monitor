import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { decodeJpeg } from "@/lib/api-schemas/mobile-photos";
import { specialMeta, specialPhotoPath } from "@/lib/api-schemas/mobile-special";
import { offeredSpecialForms } from "@/lib/api-schemas/mobile-special.server";

export const Route = createFileRoute("/api/public/mobile/special/photos")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "uploadSpecialPhoto",
        summary: "Keep one picture for a special form entry before the entry itself is sent; sending the same picture again is safe",
        input: z.object({
          formId: z.string().min(1).max(160),
          /** The entry the picture belongs to. */
          entryId: z.uuid(),
          /** Made on the phone when the picture is taken, so a retry never stores it twice. */
          photoId: z.uuid(),
          /** A JPEG image, base64 encoded. */
          image: z.string().min(8).max(960_000),
        }),
        output: z.object({ path: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const form = (await offeredSpecialForms(supabase, userId)).find((item) => item.id === input.formId.trim().toLowerCase());
          const bucket = form ? specialMeta(form.code)?.bucket : null;
          if (!form || !bucket) throw apiError(403, "Your account is not set up to attach pictures to this form");
          const decoded = decodeJpeg(input.image);
          if ("problem" in decoded) throw apiError(400, decoded.problem);
          const path = specialPhotoPath(form.code, { userId, entryId: input.entryId, projectId: form.project.id }, input.photoId);
          // Stored as the caller, in their own folder, so the storage rules decide exactly as for the web app.
          const store = bucket === "bloomberg-evidence" ? supabase.storage.from("bloomberg-evidence") : bucket === "irf-evidence" ? supabase.storage.from("irf-evidence") : bucket === "seeclear-evidence" ? supabase.storage.from("seeclear-evidence") : supabase.storage.from("beneficiary-media");
          const { error } = await store.upload(path, decoded.bytes, { contentType: "image/jpeg", upsert: false });
          if (error) {
            const status = String((error as { statusCode?: unknown; status?: unknown }).statusCode ?? (error as { status?: unknown }).status ?? "");
            // The same picture sent again after a lost reply is already there.
            if (status === "409" || /already exists|duplicate/i.test(error.message)) return { path };
            if (status === "403" || /row-level security|not authorized|unauthorized/i.test(error.message)) throw apiError(403, "Your account cannot store pictures for this form");
            throw error;
          }
          return { path };
        },
      }),
    ),
  },
});
