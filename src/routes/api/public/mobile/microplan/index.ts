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
          // Corrections delete their transient IDs. Check every row ID, not just the community ID,
          // so a lost reply can resume the missing corrections without inserting saved settlements twice.
          let alreadySent = false;
          for (let attempt = 0; attempt < 2; attempt++) {
            const sent = await supabase.from("microplan_entries").select("id").in("id", ids).eq("created_by", userId);
            if (sent.error) throw sent.error;
            const saved = new Set((sent.data ?? []).map((row) => row.id));
            alreadySent ||= saved.size > 0;
            if (saved.size === ids.length) return { id: input.entryId, alreadySent: true };
            const pending = rows.map((row, at) => ({ row, at, id: ids[at] ?? input.entryId })).filter(({ id }) => !saved.has(id));
            const units = pending.map(({ row, at, id }) => repeatUnit({ ...row, ame_microplan: marks[at] ?? null }, id));
            const found = await supabase.rpc("microplan_existing_entries", { _project: input.projectId, _rows: units as unknown as Json });
            if (found.error) throw found.error;
            const decision = repeatDecision(readRepeatMatches(found.data), repeatAnswer(input.answers[REPEAT_QUESTION]));
            if (!decision.ok) throw apiError(409, repeatRefusal(decision));
            const { error } = await supabase.from("microplan_entries").insert(
              pending.map(({ row, at, id }, pendingAt) => {
                const mark = marks[at] ?? null;
                return {
                  ...row,
                  cdd_details: row.cdd_details as unknown as NonNullable<Json>,
                  id,
                  project_id: input.projectId,
                  created_by: userId,
                  updated_by: userId,
                  ...(mark ? { geotagged: true } : {}),
                  extra_metadata: { mobile_app: { completed_at: input.completedAt }, ...(mark ? { ame_microplan: mark } : {}), ...(decision.targets.has(pendingAt) ? { ame_correction: { of: decision.targets.get(pendingAt) } } : {}) } as unknown as NonNullable<Json>,
                };
              }),
            );
            if (!error) return { id: input.entryId, alreadySent };
            if (error.code !== "23505") throw error;
            // A concurrent send may have saved some IDs. Re-read under this user's RLS and
            // resume once; IDs owned by another person must never be accepted as this user's send.
          }
          throw apiError(409, "This entry was already sent from another account");
        },
      }),
    ),
  },
});
