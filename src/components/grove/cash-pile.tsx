import { cashPileBreakdown, formatUsd, layoutCashPile, type CashPileSize } from "@/lib/grove/cash-pile";
import { grovePublicUrl } from "@/lib/grove/bot-characters";
import { cn } from "@/lib/cn";

export function CashPile({
  amount,
  seed,
  size = "md",
  showAmount = true,
}: {
  amount: number;
  seed: string;
  size?: CashPileSize;
  showAmount?: boolean;
}) {
  const pile = cashPileBreakdown(amount, seed);
  const layout = layoutCashPile(pile.visible, size);
  return (
    <div
      className={cn("cash-pile", `cash-pile-${size}`)}
      data-cash-pile={seed}
      data-cash-amount={pile.amount}
      data-cash-bags={pile.bags}
      data-cash-stacks={pile.stacks}
      data-cash-loose={pile.loose ?? ""}
    >
      <div
        className="cash-pile-stage"
        style={{ width: layout.width, height: layout.height }}
        aria-hidden={pile.pieces.length === 0}
      >
        {layout.items.map((item, index) => (
          <img
            key={`${item.kind}-${index}`}
            src={grovePublicUrl(item.src)}
            alt=""
            className={cn("cash-pile-piece", `is-${item.kind}`)}
            data-cash-kind={item.kind}
            style={{
              left: item.left,
              bottom: item.bottom,
              width: item.width,
              height: item.height,
              zIndex: item.z,
              transform: `rotate(${item.rot}deg)`,
            }}
          />
        ))}
        {pile.overflow > 0 ? <span className="cash-pile-more">+{pile.overflow}</span> : null}
        {pile.pieces.length === 0 ? <span className="cash-pile-empty" /> : null}
      </div>
      {showAmount ? <p className="cash-pile-amount">{formatUsd(amount)}</p> : null}
    </div>
  );
}
