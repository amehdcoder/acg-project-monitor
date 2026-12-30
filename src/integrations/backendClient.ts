import { BACKEND_PUBLISHABLE_KEY, BACKEND_URL } from "@/integrations/backendConfig";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/types";
import { brokeredPreviewStorage } from "./supabase/previewAuthStorage";

const SUPABASE_URL = BACKEND_URL;
const SUPABASE_PUBLISHABLE_KEY = BACKEND_PUBLISHABLE_KEY;

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    persistSession: true,
    autoRefreshToken: true,
  },
});
