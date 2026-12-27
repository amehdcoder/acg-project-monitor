// Server-only helpers shared by the mobile app's operations: who the caller is and which projects they belong to.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

type Client = SupabaseClient<Database>;

export interface MobileAccount {
  name: string;
  email: string | null;
  /** False once an administrator has switched the account off. */
  active: boolean;
  /** False while the account still waits for an administrator's approval. */
  approved: boolean;
}

export async function readAccount(supabase: Client, userId: string): Promise<MobileAccount> {
  const { data, error } = await supabase
    .from("profiles")
    .select("first_name, last_name, email, is_active, approval_status, is_owner")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const name = [data?.first_name, data?.last_name].filter(Boolean).join(" ").trim();
  const owner = data?.is_owner === true;
  return {
    name: name || data?.email || "Signed in",
    email: data?.email ?? null,
    active: owner || data?.is_active !== false,
    approved: owner || data?.approval_status === "approved",
  };
}

/**
 * The phone stays signed in for good, so every operation checks that the account is still switched on:
 * switching an account off on the web stops the phone too.
 */
export async function requireActiveAccount(supabase: Client, userId: string): Promise<MobileAccount> {
  const account = await readAccount(supabase, userId);
  if (!account.active) throw apiError(403, "This account has been switched off. Ask your administrator.");
  return account;
}

export interface MemberProject {
  id: string;
  name: string;
}

/**
 * The projects Forms shows, by the same rule as the web app (src/lib/formsProjectMembership.ts): the projects a
 * person is a member of, and for administrators the projects their access lets them see.
 */
export async function memberProjects(supabase: Client, userId: string): Promise<MemberProject[]> {
  const admin = await supabase.rpc("is_admin", { _user_id: userId });
  if (admin.error) throw admin.error;
  if (admin.data === true) {
    const { data, error } = await supabase.from("projects").select("id, name").order("name", { ascending: true }).limit(1000);
    if (error) throw error;
    return data;
  }
  const assignments = await supabase.from("user_project_assignments").select("project_id").eq("user_id", userId).limit(1000);
  if (assignments.error) throw assignments.error;
  const ids = [...new Set(assignments.data.map((row) => row.project_id))];
  if (!ids.length) return [];
  const { data, error } = await supabase.from("projects").select("id, name").in("id", ids).order("name", { ascending: true });
  if (error) throw error;
  return data;
}
