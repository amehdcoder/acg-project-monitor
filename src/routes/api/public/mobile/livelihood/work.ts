import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { placeOf } from "@/lib/api-schemas/mobile";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { LivelihoodCounts, LivelihoodList, livelihoodTasks, LivelihoodWorkRow } from "@/lib/api-schemas/mobile-livelihood";
import { loadLivelihood, pathwayRows } from "@/lib/api-schemas/mobile-livelihood.server";

const PAGE = 30;

export const Route = createFileRoute("/api/public/mobile/livelihood/work")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listLivelihoodWork",
        summary: "People on the Graduation pathway who are owed an assessment, a home verification, or a stage or repeating support, with the size of each list",
        input: z.object({
          projectId: z.uuid(),
          /** Leave out to get only the counts. */
          list: LivelihoodList.optional(),
          offset: z.number().int().min(0).max(100000).optional(),
        }),
        output: z.object({ records: z.array(LivelihoodWorkRow), nextOffset: z.number().nullable(), counts: LivelihoodCounts }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const context = await loadLivelihood(supabase, userId, input.projectId);
          const today = new Date().toISOString().slice(0, 10);
          const people = await pathwayRows(supabase, input.projectId, context.componentKeys);
          const counts = { assess: 0, verify: 0, stage: 0 };
          const listed: z.input<typeof LivelihoodWorkRow>[] = [];
          for (const person of people) {
            for (const task of livelihoodTasks(person.facts, today)) {
              counts[task.list]++;
              if (task.list === input.list) {
                listed.push({ id: person.id, caseId: person.case_id, fullName: person.full_name, place: placeOf(person), line: task.line, since: task.since, overdue: task.overdue });
              }
            }
          }
          // Lapsed support first, then whoever has waited longest; people with no date last.
          listed.sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.since ?? "9999").localeCompare(b.since ?? "9999") || a.id.localeCompare(b.id));
          const offset = input.offset ?? 0;
          const records = listed.slice(offset, offset + PAGE);
          return { records, nextOffset: offset + PAGE < listed.length ? offset + PAGE : null, counts };
        },
      }),
    ),
  },
});
