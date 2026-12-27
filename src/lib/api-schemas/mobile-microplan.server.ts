// Server-only: which projects offer the Geo Microplanning entry form to the caller.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { MICROPLAN_FORM_VERSION, type ProjectScope } from "./mobile-microplan";

type Client = SupabaseClient<Database>;

export interface MicroplanProject {
  id: string;
  name: string;
  updatedAt: string;
  scope: ProjectScope;
}

/**
 * The form is offered where the caller may add entries (the database's own access rule), and for people whose
 * access covers every project (the Owner, granted administrators) only in projects where microplanning is in
 * use: enabled for the project, locked to it, a personal role in it, or entries already there.
 */
export async function microplanProjects(supabase: Client, userId: string): Promise<MicroplanProject[]> {
  const access = await supabase.rpc("get_my_microplan_project_access");
  if (access.error) throw access.error;
  const rows = (access.data ?? []).filter((row) => row.access_level !== "none");
  if (!rows.length) return [];

  const [grants, locks, roles] = await Promise.all([
    supabase.from("microplan_project_grants").select("project_id").limit(1000),
    supabase.from("microplan_workspace_locks").select("project_id").limit(1000),
    supabase.from("microplan_project_roles").select("project_id").eq("user_id", userId).limit(1000),
  ]);
  // A list the caller may not read simply adds nothing; the access rule above has already answered.
  const inUse = new Set([...(grants.data ?? []), ...(locks.data ?? []), ...(roles.data ?? [])].map((row) => row.project_id));
  const unsure = rows.filter((row) => row.access_level !== "entry" && !inUse.has(row.project_id));
  const withEntries = await Promise.all(
    unsure.map(async (row) => {
      const found = await supabase.from("microplan_entries").select("id").eq("project_id", row.project_id).limit(1);
      return !found.error && found.data.length > 0 ? row.project_id : null;
    }),
  );
  for (const id of withEntries) if (id) inUse.add(id);
  const offered = rows.filter((row) => row.access_level === "entry" || inUse.has(row.project_id));
  if (!offered.length) return [];

  const projects = await supabase
    .from("projects")
    .select("id, name, updated_at, scope_states, scope_lgas, scope_wards")
    .in(
      "id",
      offered.map((row) => row.project_id),
    );
  if (projects.error) throw projects.error;
  const byId = new Map(projects.data.map((project) => [project.id, project]));
  return offered.map((row) => {
    const project = byId.get(row.project_id);
    const changed = project?.updated_at ? new Date(project.updated_at).toISOString() : MICROPLAN_FORM_VERSION;
    return {
      id: row.project_id,
      name: project?.name ?? row.project_name,
      updatedAt: changed > MICROPLAN_FORM_VERSION ? changed : MICROPLAN_FORM_VERSION,
      scope: { states: project?.scope_states ?? [], lgas: project?.scope_lgas ?? [], wards: project?.scope_wards ?? [] },
    };
  });
}
