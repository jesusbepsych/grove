export const CASH_BAG_DOLLARS = 1000;
export const CASH_STACK_DOLLARS = 250;
export const CASH_FAN_DOLLARS = 100;
export const CASH_PILE_CAP = 12;

export type CashPieceKind = "bag" | "stack" | "fan" | "bill";

export type CashPiece = {
  kind: CashPieceKind;
  variant: number;
  src: string;
};

export type CashPileBreakdown = {
  amount: number;
  bags: number;
  stacks: number;
  remainder: number;
  loose: "fan" | "bill" | null;
  pieces: CashPiece[];
  overflow: number;
  visible: CashPiece[];
};

const BAG_SRCS = ["/ledger/money-bag-1.webp", "/ledger/money-bag-2.webp"] as const;
const STACK_SRCS = [
  "/ledger/cash-stack-1.webp",
  "/ledger/cash-stack-2.webp",
  "/ledger/cash-stack-3.webp",
] as const;

function money(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount * 100) / 100;
}

function variantFor(kind: CashPieceKind, index: number, seed: number): number {
  if (kind === "bag") return (seed + index) % BAG_SRCS.length;
  if (kind === "stack") return (seed + index) % STACK_SRCS.length;
  return 0;
}

function srcFor(kind: CashPieceKind, variant: number): string {
  if (kind === "bag") return BAG_SRCS[variant % BAG_SRCS.length]!;
  if (kind === "stack") return STACK_SRCS[variant % STACK_SRCS.length]!;
  if (kind === "fan") return "/ledger/loose-bills-fan.webp";
  return "/ledger/single-bill.webp";
}

/** Deterministic cash-pile breakdown: $1,000 bags, $250 stacks, then loose bills. */
export function cashPileBreakdown(amount: number, seedKey = ""): CashPileBreakdown {
  const dollars = money(amount);
  const bags = Math.floor(dollars / CASH_BAG_DOLLARS);
  const afterBags = Math.round((dollars - bags * CASH_BAG_DOLLARS) * 100) / 100;
  const stacks = Math.floor(afterBags / CASH_STACK_DOLLARS);
  const remainder = Math.round((afterBags - stacks * CASH_STACK_DOLLARS) * 100) / 100;
  const loose: CashPileBreakdown["loose"] =
    remainder <= 0 ? null : remainder >= CASH_FAN_DOLLARS ? "fan" : "bill";

  let seed = 0;
  for (let i = 0; i < seedKey.length; i += 1) seed = (seed * 33 + seedKey.charCodeAt(i)) >>> 0;

  const pieces: CashPiece[] = [];
  for (let i = 0; i < bags; i += 1) {
    const variant = variantFor("bag", i, seed);
    pieces.push({ kind: "bag", variant, src: srcFor("bag", variant) });
  }
  for (let i = 0; i < stacks; i += 1) {
    const variant = variantFor("stack", i, seed);
    pieces.push({ kind: "stack", variant, src: srcFor("stack", variant) });
  }
  if (loose) {
    pieces.push({ kind: loose, variant: 0, src: srcFor(loose, 0) });
  }

  const overflow = Math.max(0, pieces.length - CASH_PILE_CAP);
  const visible = overflow > 0 ? pieces.slice(0, CASH_PILE_CAP) : pieces;
  return { amount: dollars, bags, stacks, remainder, loose, pieces, overflow, visible };
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(money(amount) || 0);
}
