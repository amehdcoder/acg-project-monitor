import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { chatFileEnding, ChatMessage, forwardContent } from "@/lib/api-schemas/mobile-chat";
import { blockedIds, MESSAGE_COLUMNS, openGroup, openMessage, toMessages } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/search")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "searchChat",
        summary: "Messages of one chat that hold the words searched for, or the caller's starred messages there; newest first",
        input: z.object({ chatId: z.uuid(), words: z.string().trim().max(100).optional(), starred: z.boolean().optional() }),
        output: z.object({ messages: z.array(ChatMessage) }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group } = await openGroup(supabase, userId, input.chatId);
          let query = supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("chat_group_id", group.id).eq("is_deleted", false).order("created_at", { ascending: false }).limit(40);
          if (input.starred) {
            const stars = await supabase.from("chat_starred_messages").select("message_id").eq("user_id", userId).limit(500);
            if (stars.error) throw stars.error;
            if (!stars.data.length) return { messages: [] };
            query = query.in("id", stars.data.map((row) => row.message_id));
          } else {
            const words = (input.words ?? "").replace(/[%_\\]/g, (found) => `\\${found}`);
            if (words.length < 2) return { messages: [] };
            query = query.in("message_type", ["text", "poll", "event"]).ilike("content", `%${words}%`);
          }
          const [found, blocked] = await Promise.all([query, blockedIds(supabase, userId)]);
          if (found.error) throw found.error;
          return { messages: await toMessages(supabase, userId, found.data.filter((row) => !blocked.has(row.sender_id))) };
        },
      }),
      apiPost({
        name: "forwardChatMessage",
        summary: "Send a copy of a message the caller can see to another chat they belong to; the same new id twice sends it once",
        input: z.object({ messageId: z.uuid(), chatId: z.uuid(), newId: z.uuid() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const [source, { group, member }] = await Promise.all([openMessage(supabase, userId, input.messageId), openGroup(supabase, userId, input.chatId)]);
          if (!member) throw apiError(403, "Only members of that chat can send messages in it.");
          const kept = await supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("id", input.newId).maybeSingle();
          if (kept.error) throw kept.error;
          if (kept.data) {
            if (kept.data.sender_id !== userId) throw apiError(409, "This message could not be forwarded. Try again.");
            return (await toMessages(supabase, userId, [kept.data]))[0]!;
          }
          // A message may only name a file in its sender's own folder, so someone else's file is copied there first,
          // read and written as the caller; when that fails the copy carries the file's name instead.
          let file = source.attachment_url;
          if (file && !file.startsWith(`${userId}/`)) {
            const target = `${userId}/${input.newId}.${chatFileEnding(source.attachment_name ?? file, source.attachment_type ?? "")}`;
            const copied = await supabase.storage.from("chat-attachments").copy(file, target);
            file = copied.error && !/already exists|duplicate/i.test(copied.error.message) ? null : target;
          }
          const ownFile = !!file;
          const words = source.attachment_url && !file ? [source.content, `[${source.attachment_name ?? "File"}]`].filter(Boolean).join("\n") : forwardContent(source.message_type, source.content);
          const { data, error } = await supabase
            .from("chat_messages")
            .insert({
              id: input.newId,
              chat_group_id: group.id,
              sender_id: userId,
              content: words,
              message_type: source.message_type === "system" ? "text" : source.message_type,
              attachment_url: file,
              attachment_type: ownFile ? source.attachment_type : null,
              attachment_name: ownFile ? source.attachment_name : null,
              is_forwarded: true,
            })
            .select(MESSAGE_COLUMNS)
            .single();
          if (error) throw error;
          return (await toMessages(supabase, userId, [data]))[0]!;
        },
      }),
    ),
  },
});
