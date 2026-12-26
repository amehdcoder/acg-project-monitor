import { createFileRoute } from "@tanstack/react-router";
import ProgrammeFormHarness from "@/pages/ProgrammeFormHarness";

export const Route = createFileRoute("/__test/programme-form")({
  component: ProgrammeFormHarness,
});
