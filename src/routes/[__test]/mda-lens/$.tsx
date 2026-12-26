import { createFileRoute } from "@tanstack/react-router";
import MdaLensHarness from "@/pages/MdaLensHarness";

export const Route = createFileRoute("/__test/mda-lens/$")({
  component: MdaLensHarness,
});
