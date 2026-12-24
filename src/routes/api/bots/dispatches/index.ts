import { createFileRoute } from "@tanstack/react-router";
import { readDispatchListQuery } from "@/lib/grove/dispatches";
import { requireDispatchOwner } from "@/lib/grove/dispatch-viewer.server";

export const Route = createFileRoute("/api/bots/dispatches/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireDispatchOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        try {
          const query = readDispatchListQuery(new URL(request.url));
          const { listDispatches } = await import("@/lib/grove/dispatch-store.server");
          const result = await listDispatches(query, userId);
          return Response.json(
            { dispatches: result.dispatches, unreadByBotId: result.unreadByBotId },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not load dispatches.";
          const status = message.includes("limit") ? 400 : 500;
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
