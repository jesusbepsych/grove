import { createFileRoute } from "@tanstack/react-router";
import { authorizeDispatchSync } from "@/lib/grove/dispatch-sync-auth";
import { readDispatchSync } from "@/lib/grove/dispatches";

export const Route = createFileRoute("/api/bots/dispatches/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const denied = authorizeDispatchSync(request, rawBody);
        if (denied) return denied;
        let payload: unknown;
        try {
          payload = rawBody ? JSON.parse(rawBody) : {};
        } catch {
          return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
        }
        try {
          const push = readDispatchSync(payload);
          const { upsertDispatches } = await import("@/lib/grove/dispatch-store.server");
          const result = await upsertDispatches(push.dispatches);
          return Response.json(
            { ok: true, upsertedCount: result.upsertedCount },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "Sync failed.";
          return Response.json({ ok: false, error: message }, { status: 400 });
        }
      },
    },
  },
});
