import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import type { Json } from "@/integrations/supabase/types";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { countMicroplanQuestions, MICROPLAN_FORM_NAME, MicroplanFormSummary, MicroplanProblem, microplanMarks, microplanRowIds, toMicroplanRows } from "@/lib/api-schemas/mobile-microplan";
import { microplanProjects } from "@/lib/api-schemas/mobile-microplan.server";
import { REPEAT_QUESTION, readRepeatMatches, repeatAnswer, repeatDecision, repeatRefusal, repeatUnit } from "@/lib/microplanning/repeatEntry";

export const Route = createFileRoute("/api/public/mobile/microplan/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMicroplanForms",
        summary: "The projects where the caller may add Geo Microplanning entries",
        output: z.object({ forms: z.array(MicroplanFormSummary) }),
        handler: async ({ supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const questionCount = countMicroplanQuestions();
          const projects = await microplanProjects(supabase, userId);
          return {
            forms: projects.map((project) => ({
              projectId: project.id,
              projectName: project.name,
              name: MICROPLAN_FORM_NAME,
              questionCount,
              updatedAt: project.updatedAt,
            })),
          };
        },
      }),
      apiPost({
        name: "submitMicroplanEntry",
        summary: "Send one Geo Microplanning form (one entry, or its community and one per settlement); sending the same entryId again is safe",
        input: z.object({
          projectId: z.uuid(),
          /** Made on the phone when the entry is finalized, so a retry never creates a second entry. */
          entryId: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
          completedAt: z.iso.datetime({ offset: true }),
        }),
        output: z.object({ id: z.uuid(), alreadySent: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          // One entry for a community recorded as a whole, or one per settlement under it.
          let rows: ReturnType<typeof toMicroplanRows>;
          try {
            rows = toMicroplanRows(input.answers);
          } catch (error) {
            if (error instanceof MicroplanProblem) throw apiError(400, error.message);
            throw error;
          }
          // Row-level security decides whether this person may add entries to this project and place.
          const ids = await microplanRowIds(input.entryId, rows.length);
          const marks = microplanMarks(ids);
          // The same entry arriving again (a retry after a lost reply) is a success, and is not weighed again.
          const sent = await supabase.from("microplan_entries").select("id").eq("id", input.entryId).eq("created_by", userId).maybeSingle();
          if (sent.data) return { id: sent.data.id, alreadySent: true };
          // A place already on the dashboard for this facility, year, campaign and type of MDA is declined, unless the form
          // says it is a correction: then it is saved over the earlier entry, keeping what this one left blank.
          const units = rows.map((row, at) => repeatUnit({ ...row, ame_microplan: marks[at] ?? null }, ids[at] ?? input.entryId));
          const found = await supabase.rpc("microplan_existing_entries", { _project: input.projectId, _rows: units as unknown as Json });
          if (found.error) throw found.error;
          const decision = repeatDecision(readRepeatMatches(found.data), repeatAnswer(input.answers[REPEAT_QUESTION]));
          if (!decision.ok) throw apiError(409, repeatRefusal(decision));
          // Saved together: either the community and every settlement of the form arrive, or none does and the form is sent again.
          const { error } = await supabase.from("microplan_entries").insert(
            rows.map((row, at) => {
              const mark = marks[at] ?? null;
              return {
                ...row,
                cdd_details: row.cdd_details as unknown as NonNullable<Json>,
                id: ids[at] ?? input.entryId,
                project_id: input.projectId,
                created_by: userId,
                updated_by: userId,
                ...(mark ? { geotagged: true } : {}),
                extra_metadata: { mobile_app: { completed_at: input.completedAt }, ...(mark ? { ame_microplan: mark } : {}), ...(decision.targets.has(at) ? { ame_correction: { of: decision.targets.get(at) } } : {}) } as unknown as NonNullable<Json>,
              };
            }),
          );
          if (error) {
            // The same entry arriving twice (a retry after a lost reply) is a success, not a duplicate.
            if (error.code !== "23505") throw error;
            const existing = await supabase.from("microplan_entries").select("id").eq("id", input.entryId).eq("created_by", userId).maybeSingle();
            if (!existing.data) throw apiError(409, "This entry was already sent from another account");
            return { id: existing.data.id, alreadySent: true };
          }
          return { id: input.entryId, alreadySent: false };
        },
      }),
    ),
  },
});
