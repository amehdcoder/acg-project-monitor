import { createFileRoute } from "@tanstack/react-router";
import OffGridSatelliteMessenger from "@/components/SatelliteMessenger/OffGridSatelliteMessenger";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/satellite-messenger")({
  component: () => (
    <ProtectedRoute><OffGridSatelliteMessenger /></ProtectedRoute>
  ),
});
