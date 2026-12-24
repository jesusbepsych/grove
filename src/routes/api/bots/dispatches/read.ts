import { createFileRoute } from "@tanstack/react-router";
import { readDispatchReadInput } from "@/lib/grove/dispatches";
import { requireDispatchOwner } from "@/lib/grove/dispatch-viewer.server";

export const Route = createFileRoute("/api/bots/dispatches/read")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireDispatchOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
        }
        try {
          const input = readDispatchReadInput(payload);
          const { markDispatchesRead } = await import("@/lib/grove/dispatch-store.server");
          const result = await markDispatchesRead(input, userId);
          return Response.json(result, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not mark dispatches read.";
          return Response.json({ ok: false, error: message }, { status: 400 });
        }
      },
    },
  },
});
