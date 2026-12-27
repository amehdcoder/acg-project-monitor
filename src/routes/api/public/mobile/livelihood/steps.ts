import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { gateOf, loadLivelihood, loadPerson, saveGate } from "@/lib/api-schemas/mobile-livelihood.server";
import type { GraduationGate } from "@/lib/programmeModule/graduation";

export const Route = createFileRoute("/api/public/mobile/livelihood/steps")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setGraduationStep",
        summary: "Move a person along the Graduation pathway: mapped, verified, or not selected with the reason; sending it again is safe",
        input: z.object({
          /** Made on the phone when the step is saved; the step itself is safe to repeat. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          status: z.enum(["mapped", "verified", "not_selected"]),
          reason: z.string().trim().max(1000).nullable().optional(),
        }),
        output: z.object({ beneficiaryId: z.uuid(), status: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await loadPerson(supabase, input.beneficiaryId);
          const { facts } = await loadLivelihood(supabase, userId, person.project_id);
          const manager = facts.access.manageLivelihood === true;
          if (!facts.access.assessLivelihood && !facts.access.verifyLivelihood && !manager) throw apiError(403, "Your account is not set up for the Graduation pathway on this project");
          if (input.status === "not_selected") {
            if (!manager) throw apiError(403, "Only livelihood managers can make a selection decision");
            if (!input.reason) throw apiError(400, "Say why this household was not selected");
          }
          const gate = gateOf(person);
          // A step that was already taken (a retry, or a colleague got there first) is left as it stands.
          const rank = { mapped: 1, verified: 2, selected: 3, not_selected: 3 } as const;
          if (gate && (gate.status === input.status || (input.status !== "not_selected" && rank[gate.status] >= rank[input.status]))) {
            return { beneficiaryId: person.id, status: gate.status };
          }
          const now = new Date().toISOString();
          const next: GraduationGate = {
            ...(gate ?? {}),
            status: input.status,
            decision_source: "manual",
            updated_by: userId,
            ...(input.status === "mapped" ? { mapped_at: now } : {}),
            ...(input.status === "verified" ? { verified_at: now, mapped_at: gate?.mapped_at || now } : {}),
            ...(input.status === "not_selected" ? { decided_at: now, verified_at: gate?.verified_at || now, mapped_at: gate?.mapped_at || now, reason: input.reason || undefined } : {}),
          };
          await saveGate(supabase, person.id, next);
          return { beneficiaryId: person.id, status: next.status };
        },
      }),
    ),
  },
});
