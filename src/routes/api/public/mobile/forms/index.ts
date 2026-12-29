import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { memberProjects, requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { countQuestions, isDashboardForm, isFillable, MobileFormSummary, toIso, toMobileGroups } from "@/lib/api-schemas/mobile";
import { storedSpecialCode } from "@/lib/api-schemas/mobile-special.server";

export const Route = createFileRoute("/api/public/mobile/forms/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listForms",
        summary: "Active forms the caller may fill in, across their projects",
        output: z.object({ forms: z.array(MobileFormSummary) }),
        handler: async ({ supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          // The web app's rule: forms of the projects the person is a member of (for administrators, the projects
          // their access covers). Row-level security then keeps only the forms they were given access to.
          const projects = await memberProjects(supabase, userId);
          if (!projects.length) return { forms: [] };
          const forms = await supabase
            .from("forms")
            .select("id, name, description, project_id, questions, settings, updated_at")
            .eq("status", "active")
            .in(
              "project_id",
              projects.map((project) => project.id),
            )
            .order("name", { ascending: true })
            .order("id", { ascending: true })
            .limit(1000);
          if (forms.error) throw forms.error;
          const projectName = new Map(projects.map((project) => [project.id, project.name]));
          return {
            forms: forms.data
              // A form whose project the caller cannot see is not listed: Forms shows member projects only.
              // The Bloomberg, SARMAAN checklist and SAIRF rows are offered as special forms (listSpecialForms), with their
              // own questions, so they are not listed here a second time as forms that cannot be opened.
              .filter((form) => projectName.has(form.project_id) && !isDashboardForm(form.settings) && !storedSpecialCode(form))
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
                  fillable: isFillable(form),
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
