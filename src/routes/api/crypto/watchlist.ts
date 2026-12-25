import { createFileRoute } from "@tanstack/react-router";
import { readWatchlistAction } from "@/lib/grove/crypto";
import { requireCryptoOwner } from "@/lib/grove/crypto-viewer.server";

export const Route = createFileRoute("/api/crypto/watchlist")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireCryptoOwner(request);
        } catch {
          return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
        }
        try {
          const { listWatchlist } = await import("@/lib/grove/crypto-store.server");
          const { fetchQuotes } = await import("@/lib/grove/coingecko.server");
          const coins = await listWatchlist(userId);
          try {
            const quotes = await fetchQuotes(coins.map((coin) => coin.coinId));
            return Response.json(
              { ok: true, coins, ...quotes },
              { headers: { "cache-control": "no-store" } },
            );
          } catch (quoteError) {
            const message = quoteError instanceof Error ? quoteError.message : "Could not load prices.";
            return Response.json(
              {
                ok: true,
                coins,
                quotes: [],
                updatedAt: null,
                stale: true,
                source: "stale",
                error: message,
              },
              { headers: { "cache-control": "no-store" } },
            );
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not load the watchlist.";
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        let userId: string;
        try {
          userId = await requireCryptoOwner(request);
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
          const input = readWatchlistAction(payload);
          const store = await import("@/lib/grove/crypto-store.server");
          const coins =
            input.action === "add"
              ? await store.addWatchlistCoin(userId, input.coin)
              : input.action === "remove"
                ? await store.removeWatchlistCoin(userId, input.coinId)
                : input.action === "pin"
                  ? await store.pinWatchlistCoin(userId, input.coinId, input.pinned)
                  : await store.reorderWatchlist(userId, input.coinIds);
          const { fetchQuotes } = await import("@/lib/grove/coingecko.server");
          try {
            const quotes = await fetchQuotes(coins.map((coin) => coin.coinId));
            return Response.json({ ok: true, coins, ...quotes }, { headers: { "cache-control": "no-store" } });
          } catch {
            return Response.json(
              { ok: true, coins, quotes: [], updatedAt: null, stale: true, source: "stale" },
              { headers: { "cache-control": "no-store" } },
            );
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not update the watchlist.";
          const status = /Unauthorized/.test(message) ? 401 : 400;
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
