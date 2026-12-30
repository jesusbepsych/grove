import { createFileRoute } from "@tanstack/react-router";
import { handleProjectsGet } from "@/lib/grove/projects-handlers.server";

export const Route = createFileRoute("/api/projects")({
  server: {
    handlers: {
      GET: async ({ request }) => handleProjectsGet(request),
    },
  },
});
