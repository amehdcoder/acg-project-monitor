import { createFileRoute } from "@tanstack/react-router";
import CaseLink from "@/pages/CaseLink";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/cases")({
  component: () => (
    <ProtectedRoute><CaseLink /></ProtectedRoute>
  ),
});
