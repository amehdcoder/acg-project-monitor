import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { placeOf } from "@/lib/api-schemas/mobile";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { LOST_AFTER_DAYS, WorkCounts, WorkList, WorkRow } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

const PAGE = 30;
const FLAG = { due: "is_due", lost: "is_lost", unserved: "is_unserved" } as const;

export const Route = createFileRoute("/api/public/mobile/records/work")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listRecordsWork",
        summary: "People to act on in one project: follow-ups due, lost to follow-up, or no services yet, with the size of each list",
        input: z.object({
          projectId: z.uuid(),
          /** Leave out to get only the counts. */
          list: WorkList.optional(),
          offset: z.number().int().min(0).max(100000).optional(),
        }),
        output: z.object({
          records: z.array(WorkRow),
          nextOffset: z.number().nullable(),
          counts: WorkCounts,
          lostAfterDays: z.number(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.workLists) throw apiError(403, "Your account is not set up to see follow-ups on this project");

          const counted = await supabase.rpc("records_follow_up_counts", { _project: input.projectId, _lost_after: LOST_AFTER_DAYS });
          if (counted.error) throw counted.error;
          const totals = counted.data[0] ?? { due: 0, lost: 0, unserved: 0 };
          const counts = { due: totals.due, lost: totals.lost, unserved: totals.unserved };
          if (!input.list) return { records: [], nextOffset: null, counts, lostAfterDays: LOST_AFTER_DAYS };

          const offset = input.offset ?? 0;
          const base = supabase.rpc("records_follow_up_rows", { _project: input.projectId, _lost_after: LOST_AFTER_DAYS }).eq(FLAG[input.list], true);
          // Longest-waiting first for visits; newest registrations first for people with no services.
          const ordered =
            input.list === "unserved"
              ? base.order("created_at", { ascending: false })
              : base.order("next_due", { ascending: true, nullsFirst: false });
          const { data, error } = await ordered.order("id", { ascending: true }).range(offset, offset + PAGE - 1);
          if (error) throw error;
          return {
            records: data.map((row) => ({
              id: row.id,
              caseId: row.case_id,
              fullName: row.full_name,
              status: row.status,
              riskLevel: row.risk_level,
              place: placeOf(row),
              nextDue: row.next_due,
              lastContact: row.last_contact,
              serviceCount: row.service_count,
            })),
            nextOffset: data.length === PAGE ? offset + data.length : null,
            counts,
            lostAfterDays: LOST_AFTER_DAYS,
          };
        },
      }),
    ),
  },
});
