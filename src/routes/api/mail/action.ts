import { createFileRoute } from "@tanstack/react-router";
import { readMailActionInput } from "@/lib/grove/mail";
import { requireMailOwner } from "@/lib/grove/mail-viewer.server";

export const Route = createFileRoute("/api/mail/action")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireMailOwner(request);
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
          const input = readMailActionInput(payload);
          const { queueMailAction } = await import("@/lib/grove/mail-store.server");
          const result = await queueMailAction(input, userId);
          return Response.json(
            { ok: true, action: result.action, ...result.state },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not queue that action.";
          return Response.json({ ok: false, error: message }, { status: 400 });
        }
      },
    },
  },
});
