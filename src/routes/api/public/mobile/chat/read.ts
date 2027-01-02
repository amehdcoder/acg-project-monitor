import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { openGroup } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/read")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "markChatRead",
        summary: "Mark a chat group read up to its latest message, as opening it on the web does",
        input: z.object({ chatId: z.uuid() }),
        output: z.object({ read: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group } = await openGroup(supabase, userId, input.chatId);
          const { data: latest, error } = await supabase.from("chat_messages").select("id").eq("chat_group_id", group.id).eq("is_deleted", false).neq("sender_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
          if (error) throw error;
          if (!latest) return { read: false };
          const saved = await supabase.from("message_read_receipts").upsert({ message_id: latest.id, user_id: userId, read_at: new Date().toISOString() }, { onConflict: "message_id,user_id" });
          if (saved.error) throw saved.error;
          return { read: true };
        },
      }),
    ),
  },
});
