import { createFileRoute } from "@tanstack/react-router";
import { bearerMatches, syncSecret } from "@/lib/grove/calendar-sync-auth";
import { readSyncPush } from "@/lib/grove/calendar-sync";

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

export const Route = createFileRoute("/api/webhooks/calendar-sync")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await authorize(request);
        if (denied) return denied;
        const { readRoutinePull } = await import("@/lib/grove/calendar-store.server");
        const body = await readRoutinePull();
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
          const push = readSyncPush(payload);
          const { applyRoutinePush } = await import("@/lib/grove/calendar-store.server");
          const result = await applyRoutinePush(push);
          return Response.json(
            { ok: true, syncedCount: result.syncedCount, pendingMutations: result.pendingMutations },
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
