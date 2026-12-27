import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { bandLabel, cleanAssessmentAnswers, LivelihoodPathway, livelihoodTasks, pathwayPercent, stageProgress } from "@/lib/api-schemas/mobile-livelihood";
import { latestAssessment, loadLivelihood, loadPerson, pathwayRow, scorePerson } from "@/lib/api-schemas/mobile-livelihood.server";
import { FINDINGS, RECOMMENDATIONS } from "@/lib/programmeModule/livelihoodObservation";

export const Route = createFileRoute("/api/public/mobile/livelihood/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getLivelihoodPathway",
        summary: "One person's Graduation pathway: their step, latest assessment and home verification, and each delivery stage",
        input: z.object({ id: z.uuid() }),
        output: LivelihoodPathway,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await loadPerson(supabase, input.id);
          const context = await loadLivelihood(supabase, userId, person.project_id);
          const [row, assessment, visit] = await Promise.all([
            pathwayRow(supabase, person.project_id, context.componentKeys, person.id),
            latestAssessment(supabase, person.id),
            supabase
              .from("livelihood_verifications")
              .select("id, visit_date, finding, recommendation, observed_vulnerability, verifier_name")
              .eq("beneficiary_id", person.id)
              .order("created_at", { ascending: false })
              .limit(1),
          ]);
          if (!row) throw apiError(404, "Record not found");
          if (visit.error) throw visit.error;
          const seen = visit.data[0] ?? null;
          const answers = assessment && assessment.answers && typeof assessment.answers === "object" && !Array.isArray(assessment.answers) ? cleanAssessmentAnswers(assessment.answers) : {};
          const predicted = assessment ? Number(assessment.vulnerability_score) : (await scorePerson(supabase, person, {})).vulnerability;
          const stages = stageProgress(row.facts.recorded);
          return {
            id: person.id,
            projectId: person.project_id,
            fullName: person.full_name,
            caseId: person.case_id,
            residence: { state: person.state ?? "", lga: person.lga ?? "", ward: person.ward ?? "", community: person.village ?? "" },
            status: row.facts.status,
            reason: row.reason,
            assessment: assessment
              ? {
                  id: assessment.id,
                  assessedOn: assessment.assessed_on,
                  vulnerability: Math.round(Number(assessment.vulnerability_score)),
                  readiness: Math.round(Number(assessment.readiness_score)),
                  band: assessment.priority_band,
                  bandLabel: bandLabel(assessment.priority_band),
                  package: assessment.recommended_package,
                  answers,
                }
              : null,
            verification: seen
              ? {
                  id: seen.id,
                  visitDate: seen.visit_date,
                  findingLabel: FINDINGS.find((item) => item.value === seen.finding)?.label ?? seen.finding,
                  recommendationLabel: RECOMMENDATIONS.find((item) => item.value === seen.recommendation)?.label ?? null,
                  observedScore: seen.observed_vulnerability,
                  verifierName: seen.verifier_name,
                }
              : null,
            predicted: Math.round(predicted),
            stages,
            percent: pathwayPercent(stages),
            nextStage: row.facts.status === "selected" ? (stages.find((item) => item.count === 0)?.stage ?? null) : null,
            owed: livelihoodTasks(row.facts, new Date().toISOString().slice(0, 10)).map((task) => task.line),
          };
        },
      }),
    ),
  },
});
