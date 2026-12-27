import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { countQuestions, hasCustomLayout, isDashboardForm, MobileFormSummary, toIso, toMobileGroups } from "@/lib/api-schemas/mobile";

export const Route = createFileRoute("/api/public/mobile/forms/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listForms",
        summary: "Active forms the caller may fill in, across their projects",
        output: z.object({ forms: z.array(MobileFormSummary) }),
        handler: async ({ supabase }) => {
          const [forms, projects] = await Promise.all([
            supabase
              .from("forms")
              .select("id, name, description, project_id, questions, settings, updated_at")
              .eq("status", "active")
              .order("name", { ascending: true })
              .order("id", { ascending: true })
              .limit(1000),
            supabase.from("projects").select("id, name").limit(500),
          ]);
          if (forms.error) throw forms.error;
          if (projects.error) throw projects.error;
          const projectName = new Map(projects.data.map((project) => [project.id, project.name]));
          return {
            forms: forms.data
              // A form whose project the caller cannot see is not listed: Forms shows member projects only.
              .filter((form) => projectName.has(form.project_id) && !isDashboardForm(form.settings))
              .map((form) => {
                const questionCount = countQuestions(toMobileGroups(form.questions));
                const settings = form.settings as Record<string, unknown> | null;
                return {
                  id: form.id,
                  name: form.name,
                  description: form.description,
                  projectId: form.project_id,
                  projectName: projectName.get(form.project_id) ?? "Project",
                  questionCount,
                  fillable: questionCount > 0 && !hasCustomLayout(form.settings),
                  requireLocation: settings?.["requireLocation"] === true,
                  updatedAt: toIso(form.updated_at),
                };
              }),
          };
        },
      }),
    ),
  },
});
