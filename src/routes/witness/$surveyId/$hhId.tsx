import { createFileRoute } from "@tanstack/react-router";
import CESWitnessForm from "@/components/CoverageEvaluation/CESWitnessForm";

export const Route = createFileRoute("/witness/$surveyId/$hhId")({
  component: CESWitnessForm,
});
