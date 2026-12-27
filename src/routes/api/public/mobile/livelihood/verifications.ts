import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { cleanObservations, HOME_FINDINGS, MIN_OBSERVATIONS } from "@/lib/api-schemas/mobile-livelihood";
import { latestAssessment, loadLivelihood, loadPerson, scorePerson } from "@/lib/api-schemas/mobile-livelihood.server";
import { FINDINGS, RECOMMENDATIONS, scoreObservation, VERIFIER_ROLES } from "@/lib/programmeModule/livelihoodObservation";

export const Route = createFileRoute("/api/public/mobile/livelihood/verifications")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordLivelihoodVerification",
        summary: "Record a home verification visit for a person on the Graduation pathway; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the visit is saved, so a retry never records it twice. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          visitDate: z.iso.date(),
          verifierName: z.string().trim().max(160).nullable().optional(),
          verifierRole: z.string().trim().min(1).max(40),
          finding: z.string().trim().min(1).max(40),
          recommendation: z.string().trim().min(1).max(40),
          observed: z.record(z.string(), z.unknown()),
          notes: z.string().trim().max(2000).nullable().optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
        }),
        output: z.object({
          id: z.uuid(),
          findingLabel: z.string(),
          /** What was seen, 0–100; null when the home was not seen. */
          observedScore: z.number().nullable(),
          predicted: z.number(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await loadPerson(supabase, input.beneficiaryId);
          const { facts } = await loadLivelihood(supabase, userId, person.project_id);
          if (!facts.access.verifyLivelihood && !facts.access.manageLivelihood) throw apiError(403, "Your account is not set up to verify livelihood shortlists on this project");

          const finding = FINDINGS.find((item) => item.value === input.finding);
          if (!finding) throw apiError(400, "That finding is not one the register knows");
          if (!RECOMMENDATIONS.some((item) => item.value === input.recommendation)) throw apiError(400, "Choose a recommendation");
          if (!VERIFIER_ROLES.some((item) => item.value === input.verifierRole)) throw apiError(400, "Choose who made the visit");
          if (input.visitDate > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) throw apiError(400, "The visit date cannot be in the future");
          const observed = cleanObservations(input.observed);
          const seen = scoreObservation(observed);
          const atHome = HOME_FINDINGS.includes(finding.value);
          if (atHome && seen.answered < MIN_OBSERVATIONS) throw apiError(400, `Record at least ${MIN_OBSERVATIONS} observations before the visit can be used`);

          const assessment = await latestAssessment(supabase, person.id);
          const predicted = Math.round(assessment ? Number(assessment.vulnerability_score) : (await scorePerson(supabase, person, {})).vulnerability);
          const observedScore = atHome && seen.answered ? seen.score : null;
          const { error } = await supabase.from("livelihood_verifications").insert({
            id: input.id,
            project_id: person.project_id,
            module_id: person.module_id,
            opportunity_id: assessment?.opportunity_id ?? null,
            beneficiary_id: person.id,
            assessment_id: assessment?.id ?? null,
            visit_date: input.visitDate,
            verifier_id: userId,
            verifier_name: input.verifierName || null,
            verifier_role: input.verifierRole,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            finding: finding.value,
            observed,
            observed_vulnerability: observedScore,
            predicted_vulnerability: predicted,
            recommendation: input.recommendation,
            notes: input.notes || null,
          });
          // The same visit arriving twice (a retry after a lost reply) is a success, not a duplicate.
          if (error && error.code !== "23505") throw error;
          return { id: input.id, findingLabel: finding.label, observedScore, predicted };
        },
      }),
    ),
  },
});
