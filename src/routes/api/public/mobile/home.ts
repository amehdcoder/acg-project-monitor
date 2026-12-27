import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { isDashboardForm } from "@/lib/api-schemas/mobile";

const HomeProject = z.object({
  id: z.uuid(),
  name: z.string(),
  formCount: z.number(),
  /** True only where Longitudinal Beneficiary Records has an active set-up for the project. */
  recordsEnabled: z.boolean(),
  recordsTitle: z.string().nullable(),
});

export const Route = createFileRoute("/api/public/mobile/home")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMobileHome",
        summary: "Who is signed in and which of their projects have forms and beneficiary records",
        output: z.object({
          user: z.object({ name: z.string(), email: z.string().nullable() }),
          projects: z.array(HomeProject),
        }),
        handler: async ({ supabase, userId }) => {
          // Row-level security already limits each read to the caller's own projects, forms and modules.
          const [projects, forms, modules, profile] = await Promise.all([
            supabase.from("projects").select("id, name").order("name", { ascending: true }).limit(500),
            supabase.from("forms").select("id, project_id, settings").eq("status", "active").limit(2000),
            supabase.from("programme_modules").select("project_id, name, is_active").eq("is_active", true).limit(2000),
            supabase.from("profiles").select("first_name, last_name, email").eq("user_id", userId).maybeSingle(),
          ]);
          if (projects.error) throw projects.error;
          if (forms.error) throw forms.error;
          if (modules.error) throw modules.error;

          const formCount = new Map<string, number>();
          for (const form of forms.data) {
            if (isDashboardForm(form.settings)) continue;
            formCount.set(form.project_id, (formCount.get(form.project_id) ?? 0) + 1);
          }
          const moduleName = new Map<string, string>();
          for (const row of modules.data) if (!moduleName.has(row.project_id)) moduleName.set(row.project_id, row.name);

          const person = profile.data;
          const name = [person?.first_name, person?.last_name].filter(Boolean).join(" ").trim();
          return {
            user: { name: name || person?.email || "Signed in", email: person?.email ?? null },
            projects: projects.data.map((project) => ({
              id: project.id,
              name: project.name,
              formCount: formCount.get(project.id) ?? 0,
              recordsEnabled: moduleName.has(project.id),
              recordsTitle: moduleName.get(project.id) ?? null,
            })),
          };
        },
      }),
    ),
  },
});
