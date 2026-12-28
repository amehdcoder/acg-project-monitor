import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { memberProjects, requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { countQuestions, isDashboardForm, isFillable, MobileForm, toIso, toMobileGroups, toMobileTheme } from "@/lib/api-schemas/mobile";

export const Route = createFileRoute("/api/public/mobile/forms/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getForm",
        summary: "One form with its sections and questions",
        input: z.object({ id: z.uuid() }),
        output: MobileForm,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { data: form, error } = await supabase
            .from("forms")
            .select("id, name, description, project_id, questions, settings, status, updated_at")
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!form || form.status !== "active" || isDashboardForm(form.settings)) throw apiError(404, "Form not found");
          const project = (await memberProjects(supabase, userId)).find((item) => item.id === form.project_id);
          if (!project) throw apiError(404, "Form not found");
          const groups = toMobileGroups(form.questions);
          const questionCount = countQuestions(groups);
          const settings = form.settings as Record<string, unknown> | null;
          return {
            id: form.id,
            name: form.name,
            description: form.description,
            projectId: form.project_id,
            projectName: project.name,
            questionCount,
            fillable: isFillable(form),
            requireLocation: settings?.["requireLocation"] === true,
            updatedAt: toIso(form.updated_at),
            groups,
            theme: toMobileTheme(form.settings),
          };
        },
      }),
    ),
  },
});
