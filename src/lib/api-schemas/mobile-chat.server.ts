// Server-only readers for the phone's Chat tab. Every read runs as the caller, so the chat's own access rules decide.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

import { CALL_STALE_MS, type ChatCall, type ChatMessage, fullName, preview, readable } from "./mobile-chat";

type Client = SupabaseClient<Database>;
type MessageRow = Database["public"]["Tables"]["chat_messages"]["Row"];
type CallRow = Database["public"]["Tables"]["active_calls"]["Row"];

export const MESSAGE_COLUMNS = "id, chat_group_id, sender_id, content, message_type, reply_to_id, is_edited, is_deleted, created_at, updated_at, attachment_url, attachment_type, attachment_name, mentions, transcription, is_pinned" as const;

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
  const { data: group, error } = await supabase.from("chat_groups").select("id, name, icon_url, is_protected, project_id").eq("id", id).maybeSingle();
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

/** Stored rows as the phone shows them: names, reply quotes and pictures put in place. */
export async function toMessages(supabase: Client, userId: string, rows: MessageRow[]): Promise<z.infer<typeof ChatMessage>[]> {
  const replyIds = [...new Set(rows.map((row) => row.reply_to_id).filter((id): id is string => !!id))];
  const known = new Map(rows.map((row) => [row.id, row]));
  const missing = replyIds.filter((id) => !known.has(id));
  if (missing.length) {
    const { data, error } = await supabase.from("chat_messages").select(MESSAGE_COLUMNS).in("id", missing);
    if (error) throw error;
    for (const row of data) known.set(row.id, row);
  }
  const who = await names(supabase, [...known.values()].map((row) => row.sender_id));
  const pictures = rows.filter((row) => row.attachment_url && (row.attachment_type ?? "").startsWith("image/"));
  const signed = new Map<string, string>();
  if (pictures.length) {
    const { data } = await supabase.storage.from("chat-attachments").createSignedUrls(pictures.map((row) => row.attachment_url as string), 3600);
    for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
  }
  return rows.map((row) => {
    const shown = readable(row);
    const quoted = row.reply_to_id ? known.get(row.reply_to_id) : undefined;
    return {
      id: row.id,
      senderId: row.sender_id,
      senderName: who.get(row.sender_id)?.name ?? "Team member",
      mine: row.sender_id === userId,
      text: shown.text,
      label: shown.label,
      imageUrl: row.attachment_url ? (signed.get(row.attachment_url) ?? null) : null,
      reply: quoted && !quoted.is_deleted ? { senderName: who.get(quoted.sender_id)?.name ?? "Team member", text: preview(quoted) } : null,
      edited: row.is_edited,
      at: new Date(row.created_at).toISOString(),
    };
  });
}
