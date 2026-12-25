import { createFileRoute } from "@tanstack/react-router";
import XlsFormCoverHarness from "@/pages/XlsFormCoverHarness";

export const Route = createFileRoute("/__test/xlsform-cover")({
  component: XlsFormCoverHarness,
});
