import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { AssessmentResult, cleanAssessmentAnswers } from "@/lib/api-schemas/mobile-livelihood";
import { gateOf, latestAssessment, loadLivelihood, loadPerson, saveGate, scorePerson } from "@/lib/api-schemas/mobile-livelihood.server";
import { gateFromAssessment } from "@/lib/programmeModule/graduation";
import { BAND_LABELS } from "@/lib/programmeModule/livelihoodScoring";

const DECIDED = ["selected", "not_eligible", "declined", "waitlisted"];

export const Route = createFileRoute("/api/public/mobile/livelihood/assessments")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordLivelihoodAssessment",
        summary: "Save a person's livelihood vulnerability assessment, score it and move their Graduation pathway; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the assessment is saved; used when the person has no assessment yet. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
        }),
        output: AssessmentResult,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await loadPerson(supabase, input.beneficiaryId);
          const { facts } = await loadLivelihood(supabase, userId, person.project_id);
          const manager = facts.access.manageLivelihood === true;
          if (!facts.access.assessLivelihood && !manager) throw apiError(403, "Your account is not set up to do livelihood assessments on this project");

          const answers = cleanAssessmentAnswers(input.answers);
          const result = await scorePerson(supabase, person, answers);
          // A person keeps one assessment that is brought up to date, as on the web.
          const existing = await latestAssessment(supabase, person.id);
          const scored = {
            answers,
            vulnerability_score: result.vulnerability,
            readiness_score: result.readiness,
            priority_band: result.band,
            domain_scores: result.domains,
            recommended_package: result.package,
            assessed_by: userId,
          };
          if (existing) {
            const { error } = await supabase.from("livelihood_assessments").update(scored).eq("id", existing.id);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from("livelihood_assessments")
              .insert({ id: input.id, project_id: person.project_id, module_id: person.module_id, beneficiary_id: person.id, decision: "assessed", ...scored });
            // The same assessment arriving twice (a retry after a lost reply) is a success, not a duplicate.
            if (error && error.code !== "23505") throw error;
          }

          const previous = gateOf(person);
          const opportunity = existing?.opportunity_id ?? undefined;
          let gate = gateFromAssessment(result, previous?.opportunity_id === opportunity ? previous : null, new Date().toISOString(), userId);
          if (existing && DECIDED.includes(existing.decision)) {
            gate.status = existing.decision === "selected" ? "selected" : "not_selected";
            gate.decision_source = "manual";
            gate.reason = existing.decision_notes || `User decision: ${existing.decision.replace(/_/g, " ")}`;
          }
          if (opportunity) gate.opportunity_id = opportunity;
          const decides = gate.status === "selected" || gate.status === "not_selected";
          const decided = previous?.status === "selected" || previous?.status === "not_selected";
          // Only livelihood managers decide selection. A decision already made stands whatever a non-manager's
          // assessment says, finished or not; otherwise their finished assessment leaves the person verified.
          if (!manager) {
            if (decided && previous) gate = previous;
            else if (decides) gate = { ...gate, status: "verified", decided_at: undefined, reason: undefined };
          }
          if (gate !== previous) await saveGate(supabase, person.id, gate);
          return {
            id: existing?.id ?? input.id,
            vulnerability: Math.round(result.vulnerability),
            readiness: Math.round(result.readiness),
            band: result.band,
            bandLabel: BAND_LABELS[result.band],
            package: result.package,
            completeness: result.completeness,
            status: gate.status,
            reason: gate.reason ?? null,
          };
        },
      }),
    ),
  },
});
