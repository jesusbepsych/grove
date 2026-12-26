import { Link } from "@tanstack/react-router";
import { grovePublicUrl } from "@/lib/grove/bot-characters";
import { formatUsd } from "@/lib/grove/cash-pile";
import { useHomeLedger } from "@/lib/grove/use-invoices";
import { CashPile } from "./cash-pile";

export function HomeLedgerCard({ month }: { month: string }) {
  const home = useHomeLedger(month);
  return (
    <Link
      to="/ledger"
      className="home-ledger-card"
      data-home-ledger=""
      aria-label={`Open Counting House, ${formatUsd(home.billed)} billed this month, ${home.unpaidCount} unpaid`}
    >
      <img src={grovePublicUrl("/ledger/home-envelope-icon.webp")} alt="" className="home-ledger-envelope" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-[0.16em] text-mute">Counting House</p>
        <p className="font-display text-xl leading-none text-ink">{formatUsd(home.billed)}</p>
        <p className="mt-1 text-xs text-mute">
          {home.unpaidCount === 0 ? "All invoices paid" : `${home.unpaidCount} unpaid`}
        </p>
      </div>
      <CashPile amount={home.billed} seed={`home-${month}`} size="sm" showAmount={false} />
    </Link>
  );
}
