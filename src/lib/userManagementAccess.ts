import { supabase } from "@/integrations/supabase/client";

/** Continue until an empty page: a short page may be the service's row cap. */
export async function readAccessRows<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await build(rows.length, rows.length + 999);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

/** Idempotent, with explicit readback: never report a zero-row save as success. */
export async function assignProjectVerified(userId: string, projectId: string, actorId: string) {
  if (!userId || !projectId || projectId === "__none__" || !actorId) throw new Error("Select a real project and sign in before assigning access.");
  const { error } = await supabase.from("user_project_assignments").upsert(
    { user_id: userId, project_id: projectId, assigned_by: actorId, starts_at: null, expires_at: null },
    { onConflict: "user_id,project_id" },
  );
  if (error) throw error;
  const { data, error: readError } = await supabase.from("user_project_assignments")
    .select("user_id, project_id").eq("user_id", userId).eq("project_id", projectId).single();
  if (readError) throw readError;
  if (!data) throw new Error("Project assignment was not confirmed. Please try again.");
  return data;
}
