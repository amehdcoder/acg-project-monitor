import { createFileRoute } from "@tanstack/react-router";
import MdaAnalysesHarness from "@/pages/MdaAnalysesHarness";

export const Route = createFileRoute("/__test/mda-analyses")({
  component: MdaAnalysesHarness,
});
