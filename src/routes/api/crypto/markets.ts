import { createFileRoute } from "@tanstack/react-router";
import { requireCryptoOwner } from "@/lib/grove/crypto-viewer.server";

export const Route = createFileRoute("/api/crypto/markets")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireCryptoOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        try {
          const { fetchTrendingQuotes } = await import("@/lib/grove/coingecko.server");
          const quotes = await fetchTrendingQuotes();
          return Response.json({ ok: true, ...quotes }, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not load market prices.";
          const { coinGeckoStatus } = await import("@/lib/grove/coingecko.server");
          return Response.json({ ok: false, error: message }, { status: coinGeckoStatus(error) });
        }
      },
    },
  },
});
