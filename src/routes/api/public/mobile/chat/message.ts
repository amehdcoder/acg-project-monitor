import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPatch, apiPost, apiPut } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatMessage, MESSAGE_MAX, mentionIds } from "@/lib/api-schemas/mobile-chat";
import { canModerate, names, oneMessage, openMessage } from "@/lib/api-schemas/mobile-chat.server";

const Stamp = z.iso.datetime({ offset: true });

export const Route = createFileRoute("/api/public/mobile/chat/message")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChatMessageInfo",
        summary: "Who has read one message and who reacted to it",
        input: z.object({ messageId: z.uuid() }),
        output: z.object({
          sentAt: Stamp,
          readBy: z.array(z.object({ name: z.string(), at: Stamp })),
          /** Members who have not read it yet. */
          waiting: z.array(z.string()),
          reactions: z.array(z.object({ emoji: z.string(), name: z.string() })),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          const [marks, members, reactions] = await Promise.all([
            supabase.rpc("chat_read_marks", { _group: row.chat_group_id }),
            supabase.from("chat_group_members").select("user_id").eq("chat_group_id", row.chat_group_id).limit(1000),
            supabase.from("message_reactions").select("user_id, emoji").eq("message_id", row.id).limit(1000),
          ]);
          if (members.error) throw members.error;
          const at = new Date(row.created_at).getTime();
          const read = (marks.data ?? []).filter((mark) => mark.user_id !== row.sender_id && new Date(mark.read_to).getTime() >= at);
          const readIds = new Set(read.map((mark) => mark.user_id));
          const who = await names(supabase, [...members.data.map((member) => member.user_id), ...(reactions.data ?? []).map((each) => each.user_id)]);
          const name = (id: string) => (id === userId ? "You" : (who.get(id)?.name ?? "Team member"));
          return {
            sentAt: new Date(row.created_at).toISOString(),
            readBy: read.map((mark) => ({ name: name(mark.user_id), at: new Date(mark.read_to).toISOString() })),
            waiting: members.data.filter((member) => member.user_id !== row.sender_id && !readIds.has(member.user_id)).map((member) => name(member.user_id)),
            reactions: (reactions.data ?? []).map((each) => ({ emoji: each.emoji, name: name(each.user_id) })),
          };
        },
      }),
      apiPatch({
        name: "editChatMessage",
        summary: "Change the words of the caller's own message; it is then marked as edited",
        input: z.object({ messageId: z.uuid(), text: z.string().trim().min(1).max(MESSAGE_MAX) }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (row.sender_id !== userId) throw apiError(403, "Only the person who wrote a message can change it.");
          if (row.message_type !== "text") throw apiError(400, "Only a written message can be changed.");
          const { data, error } = await supabase.from("chat_messages").update({ content: input.text, is_edited: true, mentions: mentionIds(input.text) }).eq("id", row.id).eq("sender_id", userId).select("id");
          if (error) throw error;
          if (!data.length) throw apiError(403, "This message could not be changed.");
          return oneMessage(supabase, userId, row.id);
        },
      }),
      apiDelete({
        name: "deleteChatMessage",
        summary: "Remove a message for everyone: the caller's own, or anyone's when the caller runs the chat",
        input: z.object({ messageId: z.uuid() }),
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const found = await supabase.from("chat_messages").select("id, sender_id, chat_group_id, is_deleted").eq("id", input.messageId).maybeSingle();
          if (found.error) throw found.error;
          // Already gone: a second tap, or a retry after a lost answer.
          if (!found.data || found.data.is_deleted) return { deleted: true };
          if (found.data.sender_id !== userId && !(await canModerate(supabase, userId, found.data.chat_group_id))) throw apiError(403, "Only the person who wrote a message, or someone who runs this chat, can remove it.");
          const { data, error } = await supabase.from("chat_messages").update({ is_deleted: true, is_pinned: false }).eq("id", found.data.id).select("id");
          if (error) throw error;
          if (!data.length) throw apiError(403, "This message could not be removed.");
          return { deleted: true };
        },
      }),
      apiPost({
        name: "reactToChatMessage",
        summary: "Put the caller's reaction on a message, or take it off; a person has one reaction per message",
        input: z.object({ messageId: z.uuid(), emoji: z.string().min(1).max(16).nullable() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          const cleared = await supabase.from("message_reactions").delete().eq("message_id", row.id).eq("user_id", userId);
          if (cleared.error) throw cleared.error;
          if (input.emoji) {
            const added = await supabase.from("message_reactions").insert({ message_id: row.id, user_id: userId, emoji: input.emoji });
            if (added.error) throw added.error;
          }
          return oneMessage(supabase, userId, row.id);
        },
      }),
      apiPut({
        name: "flagChatMessage",
        summary: "Star a message for the caller alone, or pin it for the whole chat (people who run the chat only)",
        input: z.object({ messageId: z.uuid(), star: z.boolean().optional(), pin: z.boolean().optional() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (input.pin !== undefined) {
            if (!(await canModerate(supabase, userId, row.chat_group_id))) throw apiError(403, "Only people who run this chat can pin a message.");
            const { data, error } = await supabase.from("chat_messages").update({ is_pinned: input.pin }).eq("id", row.id).select("id");
            if (error) throw error;
            if (!data.length) throw apiError(403, "This message could not be pinned.");
          }
          if (input.star === true) {
            const { error } = await supabase.from("chat_starred_messages").upsert({ user_id: userId, message_id: row.id }, { onConflict: "user_id,message_id", ignoreDuplicates: true });
            if (error) throw error;
          } else if (input.star === false) {
            const { error } = await supabase.from("chat_starred_messages").delete().eq("user_id", userId).eq("message_id", row.id);
            if (error) throw error;
          }
          return oneMessage(supabase, userId, row.id);
        },
      }),
    ),
  },
});
