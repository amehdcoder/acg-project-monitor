import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatAttachmentIn, ChatDetail, ChatEventIn, ChatMessage, ChatPlaceIn, ChatPollIn, MESSAGE_MAX, PAGE, mentionIds } from "@/lib/api-schemas/mobile-chat";
import { blockedIds, canModerate, MESSAGE_COLUMNS, names, openGroup, runningCalls, toCall, toMessages } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChat",
        summary: "One chat group with its members, a page of messages (newest page first, each page oldest to newest) and its running call",
        input: z.object({ id: z.uuid(), before: z.iso.datetime({ offset: true }).optional() }),
        output: ChatDetail,
        handler: async ({ input, supabase, userId }) => {
          const [account, { group, member }] = await Promise.all([requireActiveAccount(supabase, userId), openGroup(supabase, userId, input.id)]);
          let query = supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("chat_group_id", group.id).eq("is_deleted", false).order("created_at", { ascending: false }).limit(PAGE + 1);
          if (input.before) query = query.lt("created_at", input.before);
          const [page, memberRows, blocked, calls, admin, pins] = await Promise.all([
            query,
            supabase.from("chat_group_members").select("user_id, role").eq("chat_group_id", group.id).limit(1000),
            blockedIds(supabase, userId),
            runningCalls(supabase, [group.id]),
            canModerate(supabase, userId, group.id),
            supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("chat_group_id", group.id).eq("is_deleted", false).eq("is_pinned", true).order("created_at", { ascending: false }).limit(5),
          ]);
          if (page.error) throw page.error;
          if (pins.error) throw pins.error;
          if (memberRows.error) throw memberRows.error;
          const more = page.data.length > PAGE;
          const rows = page.data.slice(0, PAGE).reverse().filter((row) => !blocked.has(row.sender_id));
          const who = await names(supabase, [...memberRows.data.map((row) => row.user_id), ...calls.map((call) => call.started_by)]);
          const members = memberRows.data
            .map((row) => ({ id: row.user_id, name: who.get(row.user_id)?.name ?? "Team member", avatarUrl: who.get(row.user_id)?.avatarUrl ?? null, admin: row.role === "admin", me: row.user_id === userId, blocked: blocked.has(row.user_id) }))
            .sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name));
          const pinned = pins.data.filter((row) => !blocked.has(row.sender_id));
          // One pass for the page and the pins, so a pinned message on the page is worked out once.
          const shown = await toMessages(supabase, userId, [...rows, ...pinned.filter((pin) => !rows.some((row) => row.id === pin.id))]);
          const byId = new Map(shown.map((msg) => [msg.id, msg]));
          return {
            chat: { id: group.id, name: group.name, iconUrl: group.icon_url, official: group.is_protected, member, description: group.description, admin },
            me: { id: userId, name: account.name },
            members,
            messages: rows.flatMap((row) => byId.get(row.id) ?? []),
            pinned: pinned.flatMap((row) => byId.get(row.id) ?? []),
            more,
            call: calls[0] ? toCall(calls[0], userId, who) : null,
          };
        },
      }),
      apiPost({
        name: "sendChatMessage",
        summary: "Send one message (words, a stored file, a poll, a place or an event) to a chat group the caller belongs to; sending the same message id again returns the message already kept",
        input: z
          .object({
            id: z.uuid(),
            messageId: z.uuid(),
            text: z.string().trim().max(MESSAGE_MAX).default(""),
            replyToId: z.uuid().optional(),
            attachment: ChatAttachmentIn.optional(),
            poll: ChatPollIn.optional(),
            place: ChatPlaceIn.optional(),
            event: ChatEventIn.optional(),
          })
          .refine((value) => value.text.length > 0 || !!value.attachment || !!value.poll || !!value.place || !!value.event, { message: "Write a message first." }),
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
          // A file is kept in the sender's own folder, as the web app keeps it; anything else is refused here and by the database.
          if (input.attachment && !input.attachment.path.startsWith(`${userId}/`)) throw apiError(403, "That file cannot be sent from this account.");
          const special = input.poll
            ? { message_type: "poll", content: JSON.stringify({ kind: "poll", question: input.poll.question, options: input.poll.options, allowMultiple: input.poll.multiple }) }
            : input.place
              ? { message_type: "location", content: JSON.stringify({ kind: "location", lat: input.place.lat, lng: input.place.lng, ...(input.place.label ? { label: input.place.label } : {}), ...(input.place.accuracy === undefined ? {} : { accuracy: input.place.accuracy }) }) }
              : input.event
                ? { message_type: "event", content: JSON.stringify({ kind: "event", name: input.event.name, startsAt: input.event.startsAt, ...(input.event.description ? { description: input.event.description } : {}), ...(input.event.location ? { location: input.event.location } : {}) }) }
                : { message_type: "text", content: input.text };
          const { data, error } = await supabase
            .from("chat_messages")
            .insert({
              id: input.messageId,
              chat_group_id: group.id,
              sender_id: userId,
              ...special,
              reply_to_id: input.replyToId ?? null,
              attachment_url: input.attachment?.path ?? null,
              attachment_type: input.attachment?.mime ?? null,
              attachment_name: input.attachment?.name ?? null,
              mentions: special.message_type === "text" ? mentionIds(input.text) : [],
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
