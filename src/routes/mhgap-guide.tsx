import { createFileRoute } from "@tanstack/react-router";
import MhgapGuide from "@/pages/MhgapGuide";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/mhgap-guide")({
  component: () => (
    <ProtectedRoute><MhgapGuide /></ProtectedRoute>
  ),
});
