import { cashPileBreakdown, formatUsd, type CashPiece } from "@/lib/grove/cash-pile";
import { grovePublicUrl } from "@/lib/grove/bot-characters";
import { cn } from "@/lib/cn";

function pieceStyle(piece: CashPiece, index: number, total: number): { left: number; bottom: number; z: number; rot: number; scale: number } {
  const bags = piece.kind === "bag";
  const loose = piece.kind === "fan" || piece.kind === "bill";
  const spread = Math.min(total, 8);
  const col = index % spread;
  const row = Math.floor(index / spread);
  const jitter = ((index * 17) % 7) - 3;
  return {
    left: 8 + col * (bags ? 22 : 18) + jitter,
    bottom: (bags ? 18 : loose ? 2 : 6) + row * 10,
    z: bags ? 1 + index : 8 + index,
    rot: bags ? -8 + (index % 3) * 6 : -12 + (index % 5) * 5,
    scale: bags ? 1 : loose ? 0.92 : 0.86,
  };
}

export function CashPile({
  amount,
  seed,
  size = "md",
  showAmount = true,
}: {
  amount: number;
  seed: string;
  size?: "sm" | "md" | "lg";
  showAmount?: boolean;
}) {
  const pile = cashPileBreakdown(amount, seed);
  const width = size === "sm" ? 92 : size === "lg" ? 168 : 128;
  const height = size === "sm" ? 58 : size === "lg" ? 108 : 84;
  return (
    <div className={cn("cash-pile", `cash-pile-${size}`)} data-cash-pile={seed} data-cash-amount={pile.amount}>
      <div className="cash-pile-stage" style={{ width, height }} aria-hidden={pile.pieces.length === 0}>
        {pile.visible.map((piece, index) => {
          const place = pieceStyle(piece, index, pile.visible.length);
          return (
            <img
              key={`${piece.kind}-${index}`}
              src={grovePublicUrl(piece.src)}
              alt=""
              className={cn("cash-pile-piece", `is-${piece.kind}`)}
              style={{
                left: place.left,
                bottom: place.bottom,
                zIndex: place.z,
                transform: `rotate(${place.rot}deg) scale(${place.scale})`,
              }}
            />
          );
        })}
        {pile.overflow > 0 ? <span className="cash-pile-more">+{pile.overflow}</span> : null}
        {pile.pieces.length === 0 ? <span className="cash-pile-empty" /> : null}
      </div>
      {showAmount ? <p className="cash-pile-amount">{formatUsd(amount)}</p> : null}
    </div>
  );
}
