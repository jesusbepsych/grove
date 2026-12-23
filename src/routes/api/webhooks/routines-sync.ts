import { createFileRoute } from "@tanstack/react-router";
import { bearerMatches, syncSecret } from "@/lib/grove/calendar-sync-auth";
import { readOptionalDispatches } from "@/lib/grove/dispatches";
import { readRoutinesPush } from "@/lib/grove/routines-sync";

async function authorize(request: Request): Promise<Response | null> {
  const secret = syncSecret();
  if (!secret) {
    return Response.json({ ok: false, error: "Sync secret is not configured." }, { status: 503 });
  }
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return null;
}

export const Route = createFileRoute("/api/webhooks/routines-sync")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await authorize(request);
        if (denied) return denied;
        const { readPendingBotActions } = await import("@/lib/grove/routines-store.server");
        const body = await readPendingBotActions({ markDelivered: true });
        return Response.json(body, { headers: { "cache-control": "no-store" } });
      },
      POST: async ({ request }) => {
        const denied = await authorize(request);
        if (denied) return denied;
        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
        }
        try {
          const push = readRoutinesPush(payload);
          const dispatches = readOptionalDispatches(payload);
          const { applyRoutinesPush } = await import("@/lib/grove/routines-store.server");
          const result = await applyRoutinesPush(push);
          let upsertedCount = 0;
          if (dispatches) {
            const { applyIncomingDispatches } = await import("@/lib/grove/dispatch-apply.server");
            upsertedCount = (await applyIncomingDispatches(dispatches)).upsertedCount;
          }
          return Response.json(
            { ok: true, pendingActions: result.pendingActions, upsertedCount },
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
