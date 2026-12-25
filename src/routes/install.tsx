import { createFileRoute } from "@tanstack/react-router";
import Install from "@/pages/Install";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/install")({
  component: () => (
    <ProtectedRoute><Install /></ProtectedRoute>
  ),
});
