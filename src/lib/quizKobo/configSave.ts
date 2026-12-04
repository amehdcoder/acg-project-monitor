import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/** Credential-bearing upserts run on the server, never with browser SELECT rights. */
export async function saveQuizKoboConfig(payload: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.rpc("save_quiz_kobo_config", {
    p_config: payload as Json,
  });
  if (error) throw error;
  if (!data) throw new Error("Kobo settings were not saved. Please try again.");
}