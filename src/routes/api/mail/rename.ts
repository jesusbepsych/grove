import { createFileRoute } from "@tanstack/react-router";
import { readMailRenameInput } from "@/lib/grove/mail-character-name";
import { requireMailOwner } from "@/lib/grove/mail-viewer.server";

export const Route = createFileRoute("/api/mail/rename")({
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
          const input = readMailRenameInput(payload);
          const { renameMailCharacter } = await import("@/lib/grove/mail-store.server");
          const state = await renameMailCharacter(input, userId);
          return Response.json({ ok: true, ...state }, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not rename that courier.";
          return Response.json({ ok: false, error: message }, { status: 400 });
        }
      },
    },
  },
});
