import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatCall, ChatCallSetup, iceServers } from "@/lib/api-schemas/mobile-chat";
import { isStale, names, openGroup, runningCalls, toCall } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/call")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getChatCall",
        summary: "The call running in a chat group now, if any",
        input: z.object({ chatId: z.uuid() }),
        output: z.object({ call: ChatCall.nullable() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group } = await openGroup(supabase, userId, input.chatId);
          const calls = await runningCalls(supabase, [group.id]);
          const call = calls[0];
          return { call: call ? toCall(call, userId, await names(supabase, [call.started_by])) : null };
        },
      }),
      apiPost({
        name: "startChatCall",
        summary: "Join the call running in a chat group, or start one (which rings its members); returns the room and the servers the call connects through",
        input: z.object({ chatId: z.uuid(), video: z.boolean() }),
        output: ChatCallSetup,
        handler: async ({ input, supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          const { group, member } = await openGroup(supabase, userId, input.chatId);
          if (!member) throw apiError(403, "Only members of this chat can call in it.");
          const { data: active, error } = await supabase.from("active_calls").select("*").eq("chat_group_id", group.id).eq("is_active", true).order("started_at", { ascending: false });
          if (error) throw error;
          let call = active.find((row) => !isStale(row));
          const stale = active.filter((row) => isStale(row));
          if (stale.length) {
            // A call whose starter's app closed without ending it would keep every later call from ringing.
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            await supabaseAdmin.from("active_calls").update({ is_active: false, ended_at: new Date().toISOString() }).in("id", stale.map((row) => row.id)).eq("chat_group_id", group.id);
          }
          if (!call) {
            const started = await supabase.from("active_calls").insert({ chat_group_id: group.id, started_by: userId, call_type: input.video ? "video" : "voice", room_name: `call-${group.id}` }).select("*").single();
            if (started.error) throw started.error;
            call = started.data;
          }
          const ice = iceServers({ urls: process.env["TURN_URLS"], username: process.env["TURN_USERNAME"], credential: process.env["TURN_CREDENTIAL"] });
          return {
            call: toCall(call, userId, await names(supabase, [call.started_by])),
            room: `call-${group.id}`,
            iceServers: ice.servers,
            relay: ice.relay,
            me: { id: userId, name: account.name },
          };
        },
      }),
      apiDelete({
        name: "endChatCall",
        summary: "End the call in a chat group: the caller's own call, or any call once the caller is the last person in it",
        input: z.object({ chatId: z.uuid(), last: z.boolean().optional() }),
        output: z.object({ ended: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { group, member } = await openGroup(supabase, userId, input.chatId);
          const ended = { is_active: false, ended_at: new Date().toISOString() };
          const own = await supabase.from("active_calls").update(ended).eq("chat_group_id", group.id).eq("started_by", userId).eq("is_active", true).select("id");
          if (own.error) throw own.error;
          if (own.data.length || !input.last || !member) return { ended: own.data.length > 0 };
          // The last member out closes a call its starter already left, so it stops showing as running.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const rest = await supabaseAdmin.from("active_calls").update(ended).eq("chat_group_id", group.id).eq("is_active", true).select("id");
          if (rest.error) throw rest.error;
          return { ended: rest.data.length > 0 };
        },
      }),
    ),
  },
});
