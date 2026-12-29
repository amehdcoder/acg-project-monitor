import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { decodeJpeg } from "@/lib/api-schemas/mobile-photos";
import { pictureRef } from "@/lib/api-schemas/mobile-pictures";

/** A picture never sent with its entry is removed after this long. */
const KEPT_FOR_MS = 14 * 86_400_000;

export const Route = createFileRoute("/api/public/mobile/forms/photos")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "uploadFormPicture",
        summary: "Keep one picture for a form, registration or service entry before the entry itself is sent; sending the same picture again is safe",
        input: z.object({
          /** The entry the picture belongs to. */
          entryId: z.uuid(),
          /** Made on the phone when the picture is taken, so a retry never keeps it twice. */
          photoId: z.uuid(),
          /** A JPEG image, base64 encoded. */
          image: z.string().min(8).max(960_000),
        }),
        /** What the entry's answer holds in place of the picture. */
        output: z.object({ ref: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const image = input.image.replace(/\s+/g, "");
          const decoded = decodeJpeg(image);
          if ("problem" in decoded) throw apiError(400, decoded.problem);
          const id = input.photoId.toLowerCase();
          const { error } = await supabase.from("mobile_form_pictures").insert({ id, user_id: userId, entry_id: input.entryId.toLowerCase(), image });
          if (error) {
            if (error.code !== "23505") throw error;
            // The same picture sent again after a lost reply is already kept; anyone else's id is refused.
            const mine = await supabase.from("mobile_form_pictures").select("id").eq("id", id).eq("user_id", userId).maybeSingle();
            if (!mine.data) throw apiError(409, "This picture was already sent from another account");
          }
          // Best effort: pictures whose entry was never sent do not pile up.
          await supabase.from("mobile_form_pictures").delete().eq("user_id", userId).lt("created_at", new Date(Date.now() - KEPT_FOR_MS).toISOString());
          return { ref: pictureRef(id) };
        },
      }),
    ),
  },
});
