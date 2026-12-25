import { createFileRoute } from "@tanstack/react-router";
import DeviceCollectRoute from "@/components/DeviceCollect/DeviceCollectRoute";

export const Route = createFileRoute("/collect")({
  component: DeviceCollectRoute,
});
