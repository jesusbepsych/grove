import { createFileRoute } from "@tanstack/react-router";
import { Marketplace } from "@/components/grove/marketplace";
import { Shell } from "@/components/grove/shell";

type MarketplaceSearch = {
  coin?: string;
  month?: string;
  invoice?: string;
  profile?: string;
};

export const Route = createFileRoute("/marketplace")({
  validateSearch: (search: Record<string, unknown>): MarketplaceSearch => ({
    coin: typeof search.coin === "string" && search.coin.trim() ? search.coin.trim().toLowerCase() : undefined,
    month: typeof search.month === "string" && /^\d{4}-\d{2}$/.test(search.month) ? search.month : undefined,
    invoice: typeof search.invoice === "string" && search.invoice.trim() ? search.invoice.trim() : undefined,
    profile: typeof search.profile === "string" && search.profile.trim() ? search.profile.trim() : undefined,
  }),
  component: MarketplacePage,
});

function MarketplacePage() {
  const { coin, month, invoice, profile } = Route.useSearch();
  return (
    <Shell>
      <Marketplace
        initialCoinId={coin ?? null}
        initialMonth={month}
        initialInvoiceId={invoice}
        initialProfileId={profile}
      />
    </Shell>
  );
}
