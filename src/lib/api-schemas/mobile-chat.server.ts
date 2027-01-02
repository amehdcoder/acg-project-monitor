// Server-only readers for the phone's Chat tab. Every read runs as the caller, so the chat's own access rules decide.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

import { CALL_STALE_MS, type ChatCall, type ChatMessage, fileKind, fullName, placeOf, preview, readable, RSVP } from "./mobile-chat";

type Client = SupabaseClient<Database>;
type MessageRow = Database["public"]["Tables"]["chat_messages"]["Row"];
type CallRow = Database["public"]["Tables"]["active_calls"]["Row"];

export const MESSAGE_COLUMNS = "id, chat_group_id, sender_id, content, message_type, reply_to_id, is_edited, is_deleted, created_at, updated_at, attachment_url, attachment_type, attachment_name, mentions, transcription, is_pinned, is_forwarded" as const;

export async function names(supabase: Client, ids: string[]): Promise<Map<string, { name: string; avatarUrl: string | null }>> {
  const wanted = [...new Set(ids)];
  const found = new Map<string, { name: string; avatarUrl: string | null }>();
  if (!wanted.length) return found;
  const { data, error } = await supabase.from("profiles").select("user_id, first_name, last_name, avatar_url").in("user_id", wanted);
  if (error) throw error;
  for (const row of data) found.set(row.user_id, { name: fullName(row), avatarUrl: row.avatar_url ?? null });
  return found;
}

export async function blockedIds(supabase: Client, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("chat_blocks").select("blocked_id").eq("blocker_id", userId);
  if (error) throw error;
  return new Set(data.map((row) => row.blocked_id));
}

/** The group when the caller may open it, with whether they are one of its members. */
export async function openGroup(supabase: Client, userId: string, id: string) {
  const { data: group, error } = await supabase.from("chat_groups").select("id, name, description, icon_url, is_protected, project_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!group) throw apiError(404, "Chat not found");
  const { data: mine, error: memberError } = await supabase.from("chat_group_members").select("id").eq("chat_group_id", id).eq("user_id", userId).maybeSingle();
  if (memberError) throw memberError;
  return { group, member: !!mine };
}

export const isStale = (row: Pick<CallRow, "started_at">, now = Date.now()) => now - new Date(row.started_at).getTime() > CALL_STALE_MS;

export function toCall(row: CallRow, userId: string, who: Map<string, { name: string }>): z.infer<typeof ChatCall> {
  return {
    id: row.id,
    video: row.call_type === "video",
    startedBy: row.started_by,
    startedByName: who.get(row.started_by)?.name ?? "Team member",
    startedAt: new Date(row.started_at).toISOString(),
    mine: row.started_by === userId,
  };
}

/** The calls running now in these groups, newest first; one left running for hours is not offered. */
export async function runningCalls(supabase: Client, groupIds: string[]): Promise<CallRow[]> {
  if (!groupIds.length) return [];
  const { data, error } = await supabase.from("active_calls").select("*").in("chat_group_id", groupIds).eq("is_active", true).order("started_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data.filter((row) => !isStale(row));
}

const json = (text: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
export const chatJson = json;
const word = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Whether the caller may pin in this group and remove anyone's message: an administrator, or an admin of the group. */
export async function canModerate(supabase: Client, userId: string, groupId: string): Promise<boolean> {
  const [site, group] = await Promise.all([supabase.rpc("is_admin", { _user_id: userId }), supabase.rpc("is_chat_group_admin", { _user_id: userId, _chat_group_id: groupId })]);
  return site.data === true || group.data === true;
}

/** One stored message the caller may see, with whether it is theirs. */
export async function openMessage(supabase: Client, userId: string, messageId: string): Promise<MessageRow> {
  const { data, error } = await supabase.from("chat_messages").select(MESSAGE_COLUMNS).eq("id", messageId).eq("is_deleted", false).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(404, "This message is no longer in the chat.");
  void userId;
  return data;
}

/** Stored rows as the phone shows them: names, reply quotes, files, votes, reactions and read marks put in place. */
export async function toMessages(supabase: Client, userId: string, rows: MessageRow[]): Promise<z.infer<typeof ChatMessage>[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const replyIds = [...new Set(rows.map((row) => row.reply_to_id).filter((id): id is string => !!id))];
  const known = new Map(rows.map((row) => [row.id, row]));
  const missing = replyIds.filter((id) => !known.has(id));
  const files = rows.filter((row) => row.attachment_url);
  const polls = rows.filter((row) => row.message_type === "poll").map((row) => row.id);
  const events = rows.filter((row) => row.message_type === "event").map((row) => row.id);
  const ownGroups = [...new Set(rows.filter((row) => row.sender_id === userId).map((row) => row.chat_group_id))];
  const [blocked, quoted, urls, reactions, votes, rsvps, stars, marks] = await Promise.all([
    blockedIds(supabase, userId),
    missing.length ? supabase.from("chat_messages").select(MESSAGE_COLUMNS).in("id", missing) : null,
    files.length ? supabase.storage.from("chat-attachments").createSignedUrls(files.map((row) => row.attachment_url as string), 3600) : null,
    supabase.from("message_reactions").select("message_id, user_id, emoji").in("message_id", ids).limit(5000),
    polls.length ? supabase.from("chat_poll_votes").select("message_id, user_id, option_index, created_at").in("message_id", polls).limit(5000) : null,
    events.length ? supabase.from("chat_event_rsvps").select("message_id, user_id, status, updated_at").in("message_id", events).limit(5000) : null,
    supabase.from("chat_starred_messages").select("message_id").eq("user_id", userId).in("message_id", ids),
    Promise.all(ownGroups.map(async (group) => [group, (await supabase.rpc("chat_read_marks", { _group: group })).data ?? []] as const)),
  ]);
  if (quoted?.error) throw quoted.error;
  for (const row of quoted?.data ?? []) known.set(row.id, row);
  // Newest first, so the faces beside an option or an event are the latest people to answer.
  const cast = [...(votes?.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const answered = [...(rsvps?.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const who = await names(supabase, [...[...known.values()].map((row) => row.sender_id), ...cast.map((vote) => vote.user_id), ...answered.filter((each) => each.status === "going").map((each) => each.user_id)]);
  const face = (id: string) => ({ name: id === userId ? "You" : (who.get(id)?.name ?? "Team member"), avatarUrl: who.get(id)?.avatarUrl ?? null });
  const now = Date.now();
  const signed = new Map<string, string>();
  for (const item of urls?.data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  const starred = new Set((stars.data ?? []).map((row) => row.message_id));
  const readMarks = new Map(marks.map(([group, list]) => [group, list.filter((mark) => mark.user_id !== userId).map((mark) => new Date(mark.read_to).getTime())]));

  return rows.map((row) => {
    const shown = readable(row);
    const quotedRow = row.reply_to_id ? known.get(row.reply_to_id) : undefined;
    const mine = row.sender_id === userId;
    const type = row.message_type;
    const kind = type === "poll" || type === "location" || type === "event" || type === "system" ? type : "text";
    const data = kind === "poll" || kind === "location" || kind === "event" ? json(row.content) : {};
    const url = row.attachment_url ? (signed.get(row.attachment_url) ?? null) : null;
    const fileType = fileKind(row.attachment_type);

    const tally = new Map<string, { count: number; mine: boolean }>();
    for (const each of reactions.data ?? []) {
      if (each.message_id !== row.id) continue;
      const entry = tally.get(each.emoji) ?? { count: 0, mine: false };
      entry.count += 1;
      if (each.user_id === userId) entry.mine = true;
      tally.set(each.emoji, entry);
    }

    let poll: z.infer<typeof ChatMessage>["poll"] = null;
    if (kind === "poll" && Array.isArray(data["options"])) {
      const own = cast.filter((vote) => vote.message_id === row.id);
      poll = {
        question: word(data["question"]) ?? "A poll",
        multiple: data["allowMultiple"] === true,
        voters: new Set(own.map((vote) => vote.user_id)).size,
        options: (data["options"] as unknown[]).map((option, at) => {
          const chose = own.filter((vote) => vote.option_index === at);
          return {
            text: typeof option === "string" ? option : String(option ?? ""),
            votes: chose.length,
            mine: chose.some((vote) => vote.user_id === userId),
            faces: chose.slice(0, 3).map((vote) => face(vote.user_id)),
          };
        }),
      };
    }
    let place: z.infer<typeof ChatMessage>["place"] = null;
    if (kind === "location") place = placeOf(data, now);
    let event: z.infer<typeof ChatMessage>["event"] = null;
    if (kind === "event" && word(data["startsAt"])) {
      const answers = answered.filter((each) => each.message_id === row.id);
      const own = answers.find((each) => each.user_id === userId)?.status;
      event = {
        name: word(data["name"]) ?? "An event",
        description: word(data["description"]),
        startsAt: word(data["startsAt"]) as string,
        endsAt: word(data["endsAt"]),
        location: word(data["location"]),
        going: answers.filter((each) => each.status === "going").length,
        maybe: answers.filter((each) => each.status === "maybe").length,
        no: answers.filter((each) => each.status === "no").length,
        mine: RSVP.find((status) => status === own) ?? null,
        cancelled: data["cancelled"] === true,
        faces: answers.filter((each) => each.status === "going").slice(0, 3).map((each) => face(each.user_id)),
      };
    }
    const at = new Date(row.created_at).getTime();
    return {
      id: row.id,
      senderId: row.sender_id,
      senderName: who.get(row.sender_id)?.name ?? "Team member",
      mine,
      text: shown.text,
      label: shown.label,
      imageUrl: fileType === "image" ? url : null,
      // A quote of someone the caller blocked is left out, as their messages are.
      reply: quotedRow && !quotedRow.is_deleted && !blocked.has(quotedRow.sender_id) ? { senderName: who.get(quotedRow.sender_id)?.name ?? "Team member", text: preview(quotedRow) } : null,
      edited: row.is_edited,
      at: new Date(row.created_at).toISOString(),
      kind,
      replyToId: row.reply_to_id,
      file: row.attachment_url ? { url, name: row.attachment_name ?? "File", mime: row.attachment_type ?? "application/octet-stream", kind: fileType } : null,
      poll,
      place,
      event,
      reactions: [...tally.entries()].map(([emoji, entry]) => ({ emoji, ...entry })).sort((a, b) => b.count - a.count),
      pinned: row.is_pinned,
      starred: starred.has(row.id),
      forwarded: row.is_forwarded,
      readBy: mine ? (readMarks.get(row.chat_group_id) ?? []).filter((read) => read >= at).length : 0,
    };
  });
}

/** One message as the phone shows it, read again after a change. */
export async function oneMessage(supabase: Client, userId: string, messageId: string): Promise<z.infer<typeof ChatMessage>> {
  const row = await openMessage(supabase, userId, messageId);
  return (await toMessages(supabase, userId, [row]))[0]!;
}
