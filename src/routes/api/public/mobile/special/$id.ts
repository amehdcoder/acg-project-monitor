import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { SpecialForm, specialDesign, specialGroups, specialMeta, specialTheme } from "@/lib/api-schemas/mobile-special";
import { offeredSpecialForms, specialChoices } from "@/lib/api-schemas/mobile-special.server";

export const Route = createFileRoute("/api/public/mobile/special/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSpecialForm",
        summary: "One purpose-built form with its questions and the choices this account may pick from",
        input: z.object({ id: z.string().min(1).max(160) }),
        output: SpecialForm,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const form = (await offeredSpecialForms(supabase, userId)).find((item) => item.id === input.id.trim().toLowerCase());
          const meta = form ? specialMeta(form.code) : null;
          if (!form || !meta) throw apiError(404, "Form not found");
          const groups = specialGroups(form.code, await specialChoices(supabase, userId, form.code, form.project.id));
          return {
            id: form.id,
            code: form.code,
            projectId: form.project.id,
            projectName: form.project.name,
            name: meta.name,
            description: meta.description,
            questionCount: groups.reduce((sum, group) => sum + group.questions.filter((question) => question.type !== "note").length, 0),
            updatedAt: form.updatedAt,
            requireLocation: meta.requireLocation,
            theme: specialTheme(form.code),
            groups,
            design: specialDesign(form.code, groups),
          };
        },
      }),
    ),
  },
});
