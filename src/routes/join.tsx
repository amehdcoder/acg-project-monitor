import { createFileRoute } from "@tanstack/react-router";
import JoinProject from "@/pages/JoinProject";

export const Route = createFileRoute("/join")({
  component: JoinProject,
});
