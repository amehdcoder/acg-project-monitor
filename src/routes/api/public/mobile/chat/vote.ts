import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost, apiPut } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatMessage, RSVP } from "@/lib/api-schemas/mobile-chat";
import { oneMessage, openMessage } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/vote")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "voteChatPoll",
        summary: "Choose or un-choose one option of a poll; a one-answer poll keeps only the latest choice, as on the web",
        input: z.object({ messageId: z.uuid(), option: z.number().int().min(0).max(50), on: z.boolean() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (row.message_type !== "poll") throw apiError(400, "This message is not a poll.");
          let poll: { options?: unknown; allowMultiple?: unknown } = {};
          try {
            poll = JSON.parse(row.content) as typeof poll;
          } catch {
            // Refused below: it has no options to choose.
          }
          if (!Array.isArray(poll.options) || input.option >= poll.options.length) throw apiError(400, "That choice is not in this poll.");
          // Cleared first in every case, so choosing twice never counts twice.
          let clear = supabase.from("chat_poll_votes").delete().eq("message_id", row.id).eq("user_id", userId);
          if (input.on && poll.allowMultiple === true) clear = clear.eq("option_index", input.option);
          if (!input.on) clear = clear.eq("option_index", input.option);
          const cleared = await clear;
          if (cleared.error) throw cleared.error;
          if (input.on) {
            const added = await supabase.from("chat_poll_votes").insert({ message_id: row.id, user_id: userId, option_index: input.option });
            if (added.error) throw added.error;
          }
          return oneMessage(supabase, userId, row.id);
        },
      }),
      apiPut({
        name: "answerChatEvent",
        summary: "Say whether the caller is going to an event, or take the answer back",
        input: z.object({ messageId: z.uuid(), status: z.enum(RSVP).nullable() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (row.message_type !== "event") throw apiError(400, "This message is not an event.");
          const cleared = await supabase.from("chat_event_rsvps").delete().eq("message_id", row.id).eq("user_id", userId);
          if (cleared.error) throw cleared.error;
          if (input.status) {
            const added = await supabase.from("chat_event_rsvps").insert({ message_id: row.id, user_id: userId, status: input.status });
            if (added.error) throw added.error;
          }
          return oneMessage(supabase, userId, row.id);
        },
      }),
    ),
  },
});
