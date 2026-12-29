// Server-only: reads the pictures a phone sent ahead of an entry and removes them once the entry is saved.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

import { pictureIds, withImages } from "./mobile-pictures";

type Client = SupabaseClient<Database>;

/** The answers with their pictures in place, and the pictures to remove once the entry is saved. */
export async function inlinePictures(supabase: Client, userId: string, answers: Record<string, unknown>): Promise<{ answers: Record<string, unknown>; ids: string[] }> {
  const ids = pictureIds(answers);
  if (!ids.length) return { answers, ids };
  const { data, error } = await supabase.from("mobile_form_pictures").select("id, image").eq("user_id", userId).in("id", ids);
  if (error) throw error;
  const ready = withImages(answers, new Map(data.map((row) => [row.id.toLowerCase(), row.image])));
  if (!ready) throw apiError(400, "A picture for this entry was not received. Send the entry again.");
  return { answers: ready, ids };
}

/** Best effort: a picture left behind is removed the next time its owner sends one. */
export async function forgetPictures(supabase: Client, userId: string, ids: string[]): Promise<void> {
  if (ids.length) await supabase.from("mobile_form_pictures").delete().eq("user_id", userId).in("id", ids);
}
