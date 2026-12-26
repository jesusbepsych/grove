import { createFileRoute } from "@tanstack/react-router";
import { bearerMatches, groveSignatureMatches, syncSecret } from "@/lib/grove/calendar-sync-auth";
import { readMailSyncPush } from "@/lib/grove/mail";

async function authorize(request: Request, rawBody: string): Promise<Response | null> {
  const secret = syncSecret();
  if (!secret) {
    return Response.json({ ok: false, error: "Sync secret is not configured." }, { status: 503 });
  }
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  if (!groveSignatureMatches(request.headers.get("x-grove-signature"), secret, rawBody)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return null;
}

export const Route = createFileRoute("/api/mail/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const denied = await authorize(request, rawBody);
        if (denied) return denied;
        let payload: unknown;
        try {
          payload = rawBody ? JSON.parse(rawBody) : {};
        } catch {
          return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
        }
        try {
          const push = readMailSyncPush(payload);
          const { applyMailSync } = await import("@/lib/grove/mail-store.server");
          const { enqueueMailroomWebhookFlush } = await import("@/lib/grove/mail-webhook-debounce.server");
          enqueueMailroomWebhookFlush();
          const result = await applyMailSync(push);
          return Response.json(
            { ok: true, pendingActions: result.pendingActions },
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
