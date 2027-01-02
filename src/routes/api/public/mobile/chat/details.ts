import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPatch, apiPut } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatEventIn, ChatMessage, eventContent, placeOf, RSVP } from "@/lib/api-schemas/mobile-chat";
import { chatJson, names, oneMessage, openMessage } from "@/lib/api-schemas/mobile-chat.server";

const Stamp = z.iso.datetime({ offset: true });
const Person = z.object({ name: z.string(), avatarUrl: z.string().nullable(), at: Stamp });

export const Route = createFileRoute("/api/public/mobile/chat/details")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChatAnswers",
        summary: "Who chose each option of a poll, or who is going, may go and cannot go to an event; latest first",
        input: z.object({ messageId: z.uuid() }),
        output: z.object({
          poll: z.array(z.object({ text: z.string(), people: z.array(Person) })).nullable(),
          event: z.object({ going: z.array(Person), maybe: z.array(Person), no: z.array(Person) }).nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          const data = chatJson(row.content);
          if (row.message_type === "poll" && Array.isArray(data["options"])) {
            const votes = await supabase.from("chat_poll_votes").select("user_id, option_index, created_at").eq("message_id", row.id).order("created_at", { ascending: false }).limit(5000);
            if (votes.error) throw votes.error;
            const who = await names(supabase, votes.data.map((vote) => vote.user_id));
            return {
              event: null,
              poll: (data["options"] as unknown[]).map((option, at) => ({
                text: typeof option === "string" ? option : String(option ?? ""),
                people: votes.data
                  .filter((vote) => vote.option_index === at)
                  .map((vote) => ({ name: vote.user_id === userId ? "You" : (who.get(vote.user_id)?.name ?? "Team member"), avatarUrl: who.get(vote.user_id)?.avatarUrl ?? null, at: new Date(vote.created_at).toISOString() })),
              })),
            };
          }
          if (row.message_type === "event") {
            const answers = await supabase.from("chat_event_rsvps").select("user_id, status, updated_at").eq("message_id", row.id).order("updated_at", { ascending: false }).limit(5000);
            if (answers.error) throw answers.error;
            const who = await names(supabase, answers.data.map((each) => each.user_id));
            const list = (status: (typeof RSVP)[number]) =>
              answers.data
                .filter((each) => each.status === status)
                .map((each) => ({ name: each.user_id === userId ? "You" : (who.get(each.user_id)?.name ?? "Team member"), avatarUrl: who.get(each.user_id)?.avatarUrl ?? null, at: new Date(each.updated_at).toISOString() }));
            return { poll: null, event: { going: list("going"), maybe: list("maybe"), no: list("no") } };
          }
          throw apiError(400, "This message is not a poll or an event.");
        },
      }),
      apiPut({
        name: "changeChatEvent",
        summary: "Change the caller's own event, or call it off; answers already given are kept",
        input: z.object({ messageId: z.uuid(), event: ChatEventIn.optional(), cancelled: z.boolean().optional() }).refine((value) => !!value.event || value.cancelled !== undefined, { message: "Nothing to change." }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (row.message_type !== "event") throw apiError(400, "This message is not an event.");
          if (row.sender_id !== userId) throw apiError(403, "Only the person who made an event can change it.");
          const kept = chatJson(row.content);
          const next = input.event ? (JSON.parse(eventContent(input.event, kept)) as Record<string, unknown>) : kept;
          if (input.cancelled !== undefined) {
            if (input.cancelled) next["cancelled"] = true;
            else delete next["cancelled"];
          }
          const { data, error } = await supabase.from("chat_messages").update({ content: JSON.stringify(next) }).eq("id", row.id).eq("sender_id", userId).select("id");
          if (error) throw error;
          if (!data.length) throw apiError(403, "This event could not be changed.");
          return oneMessage(supabase, userId, row.id);
        },
      }),
      apiPatch({
        name: "moveChatPlace",
        summary: "Move the caller's own live location to where they are now, or stop sharing it",
        input: z.object({ messageId: z.uuid(), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(), accuracy: z.number().nonnegative().optional(), stop: z.boolean().optional() }),
        output: ChatMessage,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const row = await openMessage(supabase, userId, input.messageId);
          if (row.message_type !== "location") throw apiError(400, "This message is not a location.");
          if (row.sender_id !== userId) throw apiError(403, "Only the person sharing a location can change it.");
          const kept = chatJson(row.content);
          const now = Date.now();
          // One that already ended is returned as it is: a late update from a phone never starts it again.
          if (!placeOf(kept, now)?.live) return oneMessage(supabase, userId, row.id);
          const stamp = new Date(now).toISOString();
          const next: Record<string, unknown> = { ...kept };
          if (input.lat !== undefined && input.lng !== undefined) {
            next["lat"] = input.lat;
            next["lng"] = input.lng;
            next["updatedAt"] = stamp;
            if (input.accuracy !== undefined) next["accuracy"] = Math.round(input.accuracy);
          }
          if (input.stop) next["liveEnded"] = stamp;
          const { data, error } = await supabase.from("chat_messages").update({ content: JSON.stringify(next) }).eq("id", row.id).eq("sender_id", userId).select("id");
          if (error) throw error;
          if (!data.length) throw apiError(403, "This location could not be changed.");
          return oneMessage(supabase, userId, row.id);
        },
      }),
    ),
  },
});
