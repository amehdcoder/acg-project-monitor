import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Index from "@/pages/Index";
import JoinProject from "@/pages/JoinProject";
import DeviceCollectRoute from "@/components/DeviceCollect/DeviceCollectRoute";
import { useDeviceSession } from "@/hooks/useDeviceSession";

/** Standalone collector build (`VITE_APP_FLAVOR=collect`): a phone app that
 *  only ever shows the join screen and the Forms / Cases workspace. */
const COLLECTOR_APP = import.meta.env["VITE_APP_FLAVOR"] === "collect";

const CollectorHome = () => {
  const { isDeviceMode } = useDeviceSession();
  return isDeviceMode ? <DeviceCollectRoute /> : <JoinProject />;
};

export const Route = createFileRoute("/")({
  component: () => (
    COLLECTOR_APP ? <CollectorHome /> : <ProtectedRoute><Index /></ProtectedRoute>
  ),
});
