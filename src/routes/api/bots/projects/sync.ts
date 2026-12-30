import { createFileRoute } from "@tanstack/react-router";
import { handleProjectSyncPost } from "@/lib/grove/projects-handlers.server";

export const Route = createFileRoute("/api/bots/projects/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => handleProjectSyncPost(request),
    },
  },
});
