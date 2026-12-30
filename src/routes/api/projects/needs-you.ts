import { createFileRoute } from "@tanstack/react-router";
import { handleNeedsYouPost } from "@/lib/grove/projects-handlers.server";

export const Route = createFileRoute("/api/projects/needs-you")({
  server: {
    handlers: {
      POST: async ({ request }) => handleNeedsYouPost(request),
    },
  },
});
