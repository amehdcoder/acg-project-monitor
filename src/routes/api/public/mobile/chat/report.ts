import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";

export const Route = createFileRoute("/api/public/mobile/chat/report")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reportChatMessage",
        summary: "Report a chat message to the administrators; reporting the same message again keeps the first report",
        input: z.object({ messageId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
        output: z.object({ reported: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { error } = await supabase.from("chat_reports").upsert({ message_id: input.messageId, reporter_id: userId, reason: input.reason }, { onConflict: "message_id,reporter_id", ignoreDuplicates: true });
          if (error) throw error;
          return { reported: true };
        },
      }),
    ),
  },
});
