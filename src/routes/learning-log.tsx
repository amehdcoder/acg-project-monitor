import { createFileRoute } from "@tanstack/react-router";
import LearningLog from "@/pages/LearningLog";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/learning-log")({
  component: () => (
    <ProtectedRoute><LearningLog /></ProtectedRoute>
  ),
});
