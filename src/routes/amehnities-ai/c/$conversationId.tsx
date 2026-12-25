import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";

const AmehnitiesAI = lazy(() => import("@/pages/AmehnitiesAI"));

export const Route = createFileRoute("/amehnities-ai/c/$conversationId")({
  component: () => (
    <ProtectedRoute><Suspense fallback={null}><AmehnitiesAI /></Suspense></ProtectedRoute>
  ),
});
