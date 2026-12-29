import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { DeviceToken } from "@/lib/api-schemas/mobile-device";
import { deviceContext } from "@/lib/api-schemas/mobile-device.server";
import { decodeJpeg } from "@/lib/api-schemas/mobile-photos";
import { pictureRef } from "@/lib/api-schemas/mobile-pictures";

/** A picture whose entry never arrived is dropped after this long. */
const KEPT_FOR_MS = 14 * 24 * 60 * 60 * 1000;

export const Route = createFileRoute("/api/public/mobile/device/pictures")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "uploadDevicePicture",
        summary: "Keep one picture for a joined phone's entry before the entry itself is sent; sending the same picture again is safe",
        public: true,
        input: z.object({
          token: DeviceToken,
          entryId: z.uuid(),
          /** Made on the phone when the picture is taken, so a retry never keeps it twice. */
          photoId: z.uuid(),
          /** A JPEG image, base64 encoded. */
          image: z.string().min(8).max(960_000),
        }),
        output: z.object({ ref: z.string() }),
        handler: async ({ input }) => {
          const device = await deviceContext(input.token);
          if (!device.collectorUserId) throw apiError(409, "This project's account-free access is not fully set up yet. Ask your supervisor to finish it, then send again.");
          const image = input.image.replace(/\s+/g, "");
          const decoded = decodeJpeg(image);
          if ("problem" in decoded) throw apiError(400, decoded.problem);
          const id = input.photoId.toLowerCase();
          const entryId = input.entryId.toLowerCase();
          // Kept under the project's collection account, as its entries are; only the server reads them back.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.from("mobile_form_pictures").insert({ id, user_id: device.collectorUserId, entry_id: entryId, image });
          if (error) {
            if (error.code !== "23505") throw error;
            // The same picture sent again after a lost reply is already kept; an id that belongs to another entry is refused.
            const mine = await supabaseAdmin.from("mobile_form_pictures").select("id").eq("id", id).eq("user_id", device.collectorUserId).eq("entry_id", entryId).maybeSingle();
            if (!mine.data) throw apiError(409, "This picture was already sent with another entry");
          }
          await supabaseAdmin.from("mobile_form_pictures").delete().eq("user_id", device.collectorUserId).lt("created_at", new Date(Date.now() - KEPT_FOR_MS).toISOString());
          return { ref: pictureRef(id) };
        },
      }),
    ),
  },
});
