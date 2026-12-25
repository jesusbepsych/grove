import { createFileRoute } from "@tanstack/react-router";
import { requireCryptoOwner } from "@/lib/grove/crypto-viewer.server";

export const Route = createFileRoute("/api/crypto/chart")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireCryptoOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        const url = new URL(request.url);
        try {
          const { fetchCoinChart, coinGeckoStatus } = await import("@/lib/grove/coingecko.server");
          const chart = await fetchCoinChart(url.searchParams.get("id") ?? "", url.searchParams.get("days"));
          return Response.json({ ok: true, ...chart }, { headers: { "cache-control": "no-store" } });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not load that chart.";
          const { coinGeckoStatus } = await import("@/lib/grove/coingecko.server");
          const status = /Pick a coin/.test(message) ? 400 : coinGeckoStatus(error);
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
