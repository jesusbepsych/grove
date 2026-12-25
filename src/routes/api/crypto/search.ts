import { createFileRoute } from "@tanstack/react-router";
import { requireCryptoOwner } from "@/lib/grove/crypto-viewer.server";

export const Route = createFileRoute("/api/crypto/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireCryptoOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        const url = new URL(request.url);
        const query = url.searchParams.get("query") ?? "";
        try {
          const { searchCoins } = await import("@/lib/grove/coingecko.server");
          const result = await searchCoins(query);
          return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not search coins.";
          const { coinGeckoStatus } = await import("@/lib/grove/coingecko.server");
          return Response.json({ ok: false, error: message }, { status: coinGeckoStatus(error) });
        }
      },
    },
  },
});
