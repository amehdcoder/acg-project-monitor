import { createFileRoute } from "@tanstack/react-router";
import SharedDashboard from "@/pages/SharedDashboard";

export const Route = createFileRoute("/shared/dashboard/$token")({
  component: SharedDashboard,
});
