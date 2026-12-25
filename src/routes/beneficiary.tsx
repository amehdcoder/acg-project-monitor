import { createFileRoute } from "@tanstack/react-router";

// This address is rendered by a standalone shell chosen in -client-app.tsx
// before any workspace provider mounts; the route only reserves the path.
export const Route = createFileRoute("/beneficiary")({
  component: () => null,
});
