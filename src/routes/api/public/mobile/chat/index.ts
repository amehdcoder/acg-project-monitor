import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { ChatSummary, preview } from "@/lib/api-schemas/mobile-chat";
import { blockedIds, MESSAGE_COLUMNS, names, runningCalls, toCall } from "@/lib/api-schemas/mobile-chat.server";

export const Route = createFileRoute("/api/public/mobile/chat/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listChats",
        summary: "The chat groups of one project the caller can use, each with its latest message, unread count and running call",
        input: z.object({ projectId: z.uuid() }),
        output: z.object({ me: z.object({ id: z.uuid(), name: z.string() }), chats: z.array(ChatSummary) }),
        handler: async ({ input, supabase, userId }) => {
          // Asked together so the list answers in as few round trips as it can.
          const [account, first] = await Promise.all([requireActiveAccount(supabase, userId), supabase.rpc("get_my_chat_groups", { _project_id: input.projectId })]);
          if (first.error) throw first.error;
          let groups = first.data;
          // The official staff group is made and filled on first use, as on the web. A list that already has it needs no wait;
          // failing here is not a reason to show nothing.
          const ensure = supabase.rpc("ensure_hands_staff_group", { _project_id: input.projectId }).then(() => undefined, () => undefined);
          if (!groups.some((group) => group.is_protected)) {
            await ensure;
            const again = await supabase.rpc("get_my_chat_groups", { _project_id: input.projectId });
            if (!again.error) groups = again.data;
          }
          const ids = groups.map((group) => group.id);
          const [blocked, calls, details] = await Promise.all([
            blockedIds(supabase, userId),
            runningCalls(supabase, ids),
            Promise.all(
              groups.map(async (group) => {
                const [unread, latest, members] = await Promise.all([
                  supabase.rpc("get_unread_count", { p_user_id: userId, p_chat_group_id: group.id }),
                  supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("chat_group_id", group.id).eq("is_deleted", false).order("created_at", { ascending: false }).limit(5),
                  supabase.from("chat_group_members").select("id", { count: "exact", head: true }).eq("chat_group_id", group.id),
                ]);
                if (latest.error) throw latest.error;
                return { unread: unread.data ?? 0, latest: latest.data, members: members.count ?? 0 };
              }),
            ),
          ]);
          const lasts = details.map((detail) => detail.latest.find((row) => !blocked.has(row.sender_id)) ?? null);
          const who = await names(supabase, [...lasts.flatMap((row) => (row ? [row.sender_id] : [])), ...calls.map((call) => call.started_by)]);
          const chats = groups.map((group, at) => {
            const last = lasts[at] ?? null;
            const call = calls.find((row) => row.chat_group_id === group.id);
            return {
              id: group.id,
              name: group.name,
              description: group.description,
              iconUrl: group.icon_url,
              official: group.is_protected,
              members: details[at]?.members ?? 0,
              unread: details[at]?.unread ?? 0,
              last: last ? { text: preview(last), senderName: who.get(last.sender_id)?.name ?? "Team member", mine: last.sender_id === userId, at: new Date(last.created_at).toISOString() } : null,
              call: call ? toCall(call, userId, who) : null,
              sort: last ? new Date(last.created_at).getTime() : new Date(group.created_at).getTime(),
            };
          });
          // Most recent conversation first, as a messaging app lists them.
          chats.sort((a, b) => b.sort - a.sort);
          return { me: { id: userId, name: account.name }, chats };
        },
      }),
    ),
  },
});
