import { createFileRoute } from "@tanstack/react-router";
import { requireDispatchViewer } from "@/lib/grove/dispatch-viewer.server";
import { handleBotStatusGet, handleBotStatusPost } from "@/lib/grove/live-status-handlers.server";

export const Route = createFileRoute("/api/bots/status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireDispatchViewer(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        return handleBotStatusGet(request);
      },
      POST: async ({ request }) => handleBotStatusPost(request),
    },
  },
});
