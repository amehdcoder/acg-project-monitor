import { createFileRoute } from "@tanstack/react-router";
import DataCleaner from "@/pages/DataCleaner";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/data-cleaner")({
  component: () => (
    <ProtectedRoute><DataCleaner /></ProtectedRoute>
  ),
});
