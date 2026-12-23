import { createFileRoute } from "@tanstack/react-router";
import { handleDispatchSyncPost } from "@/lib/grove/live-status-handlers.server";

export const Route = createFileRoute("/api/bots/dispatches/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => handleDispatchSyncPost(request),
    },
  },
});
