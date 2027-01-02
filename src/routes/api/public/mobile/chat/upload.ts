import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { chatFileEnding, MAX_CHAT_FILE_BYTES } from "@/lib/api-schemas/mobile-chat";
import { openGroup } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/upload")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startChatUpload",
        summary: "Where to send one picture, voice note or file for a chat message; asking again for the same file is safe",
        input: z.object({
          chatId: z.uuid(),
          /** Made on the phone when the file is attached, so a retry never stores it twice. */
          fileId: z.uuid(),
          name: z.string().trim().min(1).max(200),
          mime: z.string().trim().min(3).max(120),
          size: z.number().int().min(1).max(MAX_CHAT_FILE_BYTES),
        }),
        output: z.object({
          path: z.string(),
          /** Send the file's bytes here with PUT. Null when the file is already stored. */
          uploadUrl: z.string().nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { member } = await openGroup(supabase, userId, input.chatId);
          if (!member) throw apiError(403, "Only members of this chat can send files in it.");
          // The sender's own folder, as the web app stores chat files; signed as the caller, so the storage rules decide.
          const file = `${input.fileId}.${chatFileEnding(input.name, input.mime)}`;
          const path = `${userId}/${file}`;
          const kept = await supabase.storage.from("chat-attachments").list(userId, { search: file, limit: 5 });
          if (kept.error) throw kept.error;
          if (kept.data.some((item) => item.name === file)) return { path, uploadUrl: null };
          const signed = await supabase.storage.from("chat-attachments").createSignedUploadUrl(path);
          if (signed.error) {
            if (/already exists|duplicate/i.test(signed.error.message)) return { path, uploadUrl: null };
            if (/row-level security|not authorized|unauthorized/i.test(signed.error.message)) throw apiError(403, "Your account cannot store files for this chat.");
            throw signed.error;
          }
          return { path, uploadUrl: signed.data.signedUrl };
        },
      }),
    ),
  },
});
