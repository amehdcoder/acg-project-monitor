import { createFileRoute } from "@tanstack/react-router";
import KoboHubPage from "@/components/KoboHub/KoboHubPage";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/kobo-hub/manage")({
  component: () => (
    <ProtectedRoute><KoboHubPage manage /></ProtectedRoute>
  ),
});
