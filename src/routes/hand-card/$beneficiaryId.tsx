import { createFileRoute } from "@tanstack/react-router";
import HandCard from "@/pages/HandCard";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/hand-card/$beneficiaryId")({
  component: () => (
    <ProtectedRoute><HandCard /></ProtectedRoute>
  ),
});
