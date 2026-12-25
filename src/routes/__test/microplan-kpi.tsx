import { createFileRoute } from "@tanstack/react-router";
import MicroplanKpiHarness from "@/pages/MicroplanKpiHarness";

export const Route = createFileRoute("/__test/microplan-kpi")({
  component: MicroplanKpiHarness,
});
