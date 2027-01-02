import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatDetail, ChatMessage, MESSAGE_MAX, PAGE } from "@/lib/api-schemas/mobile-chat";
import { blockedIds, MESSAGE_COLUMNS, names, openGroup, runningCalls, toCall, toMessages } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChat",
        summary: "One chat group with its members, a page of messages (newest page first, each page oldest to newest) and its running call",
        input: z.object({ id: z.uuid(), before: z.iso.datetime({ offset: true }).optional() }),
        output: ChatDetail,
        handler: async ({ input, supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          const { group, member } = await openGroup(supabase, userId, input.id);
          let query = supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("chat_group_id", group.id).eq("is_deleted", false).order("created_at", { ascending: false }).limit(PAGE + 1);
          if (input.before) query = query.lt("created_at", input.before);
          const [page, memberRows, blocked, calls] = await Promise.all([
            query,
            supabase.from("chat_group_members").select("user_id, role").eq("chat_group_id", group.id).limit(1000),
            blockedIds(supabase, userId),
            runningCalls(supabase, [group.id]),
          ]);
          if (page.error) throw page.error;
          if (memberRows.error) throw memberRows.error;
          const more = page.data.length > PAGE;
          const rows = page.data.slice(0, PAGE).reverse().filter((row) => !blocked.has(row.sender_id));
          const who = await names(supabase, [...memberRows.data.map((row) => row.user_id), ...calls.map((call) => call.started_by)]);
          const members = memberRows.data
            .map((row) => ({ id: row.user_id, name: who.get(row.user_id)?.name ?? "Team member", avatarUrl: who.get(row.user_id)?.avatarUrl ?? null, admin: row.role === "admin", me: row.user_id === userId, blocked: blocked.has(row.user_id) }))
            .sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name));
          return {
            chat: { id: group.id, name: group.name, iconUrl: group.icon_url, official: group.is_protected, member },
            me: { id: userId, name: account.name },
            members,
            messages: await toMessages(supabase, userId, rows),
            more,
            call: calls[0] ? toCall(calls[0], userId, who) : null,
          };
        },
      }),
      apiPost({
        name: "sendChatMessage",
        summary: "Send one text message to a chat group the caller belongs to; sending the same message id again returns the message already kept",
        input: z.object({ id: z.uuid(), messageId: z.uuid(), text: z.string().trim().min(1).max(MESSAGE_MAX), replyToId: z.uuid().optional() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group, member } = await openGroup(supabase, userId, input.id);
          if (!member) throw apiError(403, "Only members of this chat can send messages in it.");
          const kept = await supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("id", input.messageId).maybeSingle();
          if (kept.error) throw kept.error;
          if (kept.data) {
            if (kept.data.sender_id !== userId || kept.data.chat_group_id !== group.id) throw apiError(409, "This message could not be sent. Write it again.");
            return (await toMessages(supabase, userId, [kept.data]))[0]!;
          }
          const { data, error } = await supabase
            .from("chat_messages")
            .insert({ id: input.messageId, chat_group_id: group.id, sender_id: userId, content: input.text, message_type: "text", reply_to_id: input.replyToId ?? null })
            .select(MESSAGE_COLUMNS)
            .single();
          if (error) throw error;
          return (await toMessages(supabase, userId, [data]))[0]!;
        },
      }),
    ),
  },
});
