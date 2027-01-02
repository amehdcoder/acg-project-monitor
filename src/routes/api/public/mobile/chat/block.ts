import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";

export const Route = createFileRoute("/api/public/mobile/chat/block")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "blockChatMember",
        summary: "Hide another person's chat messages from the caller",
        input: z.object({ userId: z.uuid() }),
        output: z.object({ blocked: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          if (input.userId === userId) throw apiError(400, "You cannot block yourself.");
          const { error } = await supabase.from("chat_blocks").upsert({ blocker_id: userId, blocked_id: input.userId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
          if (error) throw error;
          return { blocked: true };
        },
      }),
      apiDelete({
        name: "unblockChatMember",
        summary: "Show a blocked person's chat messages to the caller again",
        input: z.object({ userId: z.uuid() }),
        output: z.object({ blocked: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { error } = await supabase.from("chat_blocks").delete().eq("blocker_id", userId).eq("blocked_id", input.userId);
          if (error) throw error;
          return { blocked: false };
        },
      }),
    ),
  },
});
