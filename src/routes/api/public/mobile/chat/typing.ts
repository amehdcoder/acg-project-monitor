import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { TYPING_MS } from "@/lib/api-schemas/mobile-chat";
import { blockedIds, names, openGroup } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/typing")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChatTyping",
        summary: "The first names of the other people writing in a chat right now",
        input: z.object({ chatId: z.uuid() }),
        output: z.object({ names: z.array(z.string()) }),
        handler: async ({ input, supabase, userId }) => {
          const { group } = await openGroup(supabase, userId, input.chatId);
          const since = new Date(Date.now() - TYPING_MS).toISOString();
          const [rows, blocked] = await Promise.all([supabase.from("typing_indicators").select("user_id").eq("chat_group_id", group.id).neq("user_id", userId).gte("started_at", since).limit(20), blockedIds(supabase, userId)]);
          if (rows.error) throw rows.error;
          const ids = rows.data.map((row) => row.user_id).filter((id) => !blocked.has(id));
          const who = await names(supabase, ids);
          return { names: ids.map((id) => (who.get(id)?.name ?? "Someone").split(" ")[0] ?? "Someone") };
        },
      }),
      apiPost({
        name: "setChatTyping",
        summary: "Say that the caller is writing in a chat, or has stopped; the web app shows and sets the same mark",
        input: z.object({ chatId: z.uuid(), typing: z.boolean() }),
        output: z.object({ typing: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group, member } = await openGroup(supabase, userId, input.chatId);
          if (!member) return { typing: false };
          const done = input.typing
            ? await supabase.from("typing_indicators").upsert({ chat_group_id: group.id, user_id: userId, started_at: new Date().toISOString() }, { onConflict: "chat_group_id,user_id" })
            : await supabase.from("typing_indicators").delete().eq("chat_group_id", group.id).eq("user_id", userId);
          if (done.error) throw done.error;
          return { typing: input.typing };
        },
      }),
    ),
  },
});
