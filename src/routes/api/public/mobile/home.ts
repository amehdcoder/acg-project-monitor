import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { isDashboardForm } from "@/lib/api-schemas/mobile";
import { memberProjects, readAccount } from "@/lib/api-schemas/mobile-access.server";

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
          user: z.object({
            name: z.string(),
            email: z.string().nullable(),
            /** False once an administrator has switched the account off. */
            active: z.boolean(),
            /** False while the account waits for an administrator's approval. */
            approved: z.boolean(),
          }),
          projects: z.array(HomeProject),
        }),
        handler: async ({ supabase, userId }) => {
          // Forms shows member projects only, by the web app's rule; row-level security limits the rest.
          const [projects, account] = await Promise.all([memberProjects(supabase, userId), readAccount(supabase, userId)]);
          const ids = projects.map((project) => project.id);
          const [forms, modules] = ids.length
            ? await Promise.all([
                supabase.from("forms").select("id, project_id, settings").eq("status", "active").in("project_id", ids).limit(2000),
                supabase.from("programme_modules").select("project_id, name, is_active").eq("is_active", true).in("project_id", ids).limit(2000),
              ])
            : [{ data: [], error: null }, { data: [], error: null }];
          if (forms.error) throw forms.error;
          if (modules.error) throw modules.error;

          const formCount = new Map<string, number>();
          for (const form of forms.data) {
            if (isDashboardForm(form.settings)) continue;
            formCount.set(form.project_id, (formCount.get(form.project_id) ?? 0) + 1);
          }
          const moduleName = new Map<string, string>();
          for (const row of modules.data) if (!moduleName.has(row.project_id)) moduleName.set(row.project_id, row.name);

          return {
            user: account,
            projects: projects.map((project) => ({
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
