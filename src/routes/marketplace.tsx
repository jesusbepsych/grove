import { createFileRoute } from "@tanstack/react-router";
import { Marketplace } from "@/components/grove/marketplace";
import { Shell } from "@/components/grove/shell";

type MarketplaceSearch = {
  coin?: string;
};

export const Route = createFileRoute("/marketplace")({
  validateSearch: (search: Record<string, unknown>): MarketplaceSearch => ({
    coin: typeof search.coin === "string" && search.coin.trim() ? search.coin.trim().toLowerCase() : undefined,
  }),
  component: MarketplacePage,
});

function MarketplacePage() {
  const { coin } = Route.useSearch();
  return (
    <Shell>
      <Marketplace initialCoinId={coin ?? null} />
    </Shell>
  );
}
