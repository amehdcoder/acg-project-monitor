import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { countQuestions, hasCustomLayout, isDashboardForm, MobileForm, toIso, toMobileGroups } from "@/lib/api-schemas/mobile";

export const Route = createFileRoute("/api/public/mobile/forms/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getForm",
        summary: "One form with its sections and questions",
        input: z.object({ id: z.uuid() }),
        output: MobileForm,
        handler: async ({ input, supabase }) => {
          const { data: form, error } = await supabase
            .from("forms")
            .select("id, name, description, project_id, questions, settings, status, updated_at")
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!form || form.status !== "active" || isDashboardForm(form.settings)) throw apiError(404, "Form not found");
          const project = await supabase.from("projects").select("id, name").eq("id", form.project_id).maybeSingle();
          if (project.error) throw project.error;
          if (!project.data) throw apiError(404, "Form not found");
          const groups = toMobileGroups(form.questions);
          const questionCount = countQuestions(groups);
          const settings = form.settings as Record<string, unknown> | null;
          return {
            id: form.id,
            name: form.name,
            description: form.description,
            projectId: form.project_id,
            projectName: project.data.name,
            questionCount,
            fillable: questionCount > 0 && !hasCustomLayout(form.settings),
            requireLocation: settings?.["requireLocation"] === true,
            updatedAt: toIso(form.updated_at),
            groups,
          };
        },
      }),
    ),
  },
});
