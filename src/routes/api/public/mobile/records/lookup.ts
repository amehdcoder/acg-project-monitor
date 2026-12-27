import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { MobileBeneficiarySummary, placeOf, toIso } from "@/lib/api-schemas/mobile";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { caseIdFromScan } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess, recordsByCaseId } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/records/lookup")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "findBeneficiaryByCase",
        summary: "The beneficiary record a scanned patient card or a typed case number belongs to, if the caller may see it",
        input: z.object({
          /** What the camera read from the card (a link or the case number) or what the person typed. */
          code: z.string().trim().min(1).max(600),
          /** The project the person is working in; a record there is preferred when the number exists in several. */
          projectId: z.uuid().optional(),
        }),
        output: z.object({
          /** The case number that was looked for. */
          caseId: z.string(),
          record: MobileBeneficiarySummary.extend({ projectId: z.uuid() }).nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const caseId = caseIdFromScan(input.code);
          const rows = await recordsByCaseId(supabase, caseId);
          rows.sort((a, b) => Number(b.project_id === input.projectId) - Number(a.project_id === input.projectId));
          // The team permission and a hidden Records page hold here too: a card never opens what the register would not.
          const allowed = new Map<string, boolean>();
          for (const row of rows) {
            let ok = allowed.get(row.project_id);
            if (ok === undefined) {
              const facts = await loadRecordsAccess(supabase, userId, row.project_id);
              ok = facts.access.viewRecords;
              allowed.set(row.project_id, ok);
            }
            if (!ok) continue;
            return {
              caseId,
              record: {
                id: row.id,
                projectId: row.project_id,
                caseId: row.case_id,
                fullName: row.full_name,
                status: row.status,
                riskLevel: row.risk_level,
                place: placeOf(row),
                nextFollowUpDate: row.next_follow_up_date,
                updatedAt: toIso(row.updated_at),
              },
            };
          }
          return { caseId, record: null };
        },
      }),
    ),
  },
});
