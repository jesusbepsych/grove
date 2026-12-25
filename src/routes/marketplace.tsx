import { createFileRoute } from "@tanstack/react-router";
import { Marketplace } from "@/components/grove/marketplace";
import { Shell } from "@/components/grove/shell";

export const Route = createFileRoute("/marketplace")({ component: MarketplacePage });

function MarketplacePage() {
  return (
    <Shell>
      <Marketplace />
    </Shell>
  );
}
