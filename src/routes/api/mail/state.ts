import { createFileRoute } from "@tanstack/react-router";
import { requireMailOwner } from "@/lib/grove/mail-viewer.server";

export const Route = createFileRoute("/api/mail/state")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireMailOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        try {
          const { readMailState } = await import("@/lib/grove/mail-store.server");
          const { enqueueMailroomWebhookFlush } = await import("@/lib/grove/mail-webhook-debounce.server");
          enqueueMailroomWebhookFlush();
          const state = await readMailState(userId);
          return Response.json({ ok: true, ...state }, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not load mail.";
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
