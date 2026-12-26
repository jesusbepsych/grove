import { createFileRoute } from "@tanstack/react-router";
import { CountingHouse } from "@/components/grove/counting-house";
import { Shell } from "@/components/grove/shell";

type LedgerSearch = {
  month?: string;
  invoice?: string;
};

export const Route = createFileRoute("/ledger")({
  validateSearch: (search: Record<string, unknown>): LedgerSearch => ({
    month: typeof search.month === "string" && /^\d{4}-\d{2}$/.test(search.month) ? search.month : undefined,
    invoice: typeof search.invoice === "string" && search.invoice.trim() ? search.invoice.trim() : undefined,
  }),
  component: LedgerPage,
});

function LedgerPage() {
  const { month, invoice } = Route.useSearch();
  return (
    <Shell>
      <CountingHouse initialMonth={month} initialInvoiceId={invoice} />
    </Shell>
  );
}
