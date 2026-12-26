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

export type CashPileSize = "sm" | "md" | "lg";

export type CashPileBox = {
  kind: CashPieceKind;
  src: string;
  left: number;
  bottom: number;
  width: number;
  height: number;
  z: number;
  rot: number;
};

export type CashPileLayout = {
  width: number;
  height: number;
  items: CashPileBox[];
};

const SIZE_SCALE: Record<CashPileSize, number> = {
  sm: 0.62,
  md: 0.82,
  lg: 1,
};

const PIECE_SIZE: Record<CashPieceKind, { width: number; height: number }> = {
  bag: { width: 78, height: 96 },
  stack: { width: 86, height: 64 },
  fan: { width: 80, height: 52 },
  bill: { width: 72, height: 40 },
};

function boxArea(box: CashPileBox): number {
  return Math.max(0, box.width) * Math.max(0, box.height);
}

function intersectionArea(a: CashPileBox, b: CashPileBox): number {
  const aTop = a.bottom + a.height;
  const bTop = b.bottom + b.height;
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.left + a.width, b.left + b.width);
  const bottom = Math.max(a.bottom, b.bottom);
  const top = Math.min(aTop, bTop);
  return Math.max(0, right - left) * Math.max(0, top - bottom);
}

/** Fraction of `item` covered by `other`, using axis-aligned boxes. */
export function cashPileCoveredFraction(item: CashPileBox, other: CashPileBox): number {
  const area = boxArea(item);
  if (area <= 0) return 0;
  return intersectionArea(item, other) / area;
}

export function cashPileMaxCoverage(layout: CashPileLayout): number {
  let max = 0;
  for (let i = 0; i < layout.items.length; i += 1) {
    for (let j = 0; j < layout.items.length; j += 1) {
      if (i === j) continue;
      max = Math.max(max, cashPileCoveredFraction(layout.items[i]!, layout.items[j]!));
    }
  }
  return max;
}

/** Side-by-side bags, fanned stacks, loose bills in front. Overlap stays under 60%. */
export function layoutCashPile(pieces: CashPiece[], size: CashPileSize = "md"): CashPileLayout {
  const scale = SIZE_SCALE[size];
  const bags = pieces.filter((piece) => piece.kind === "bag");
  const stacks = pieces.filter((piece) => piece.kind === "stack");
  const loose = pieces.filter((piece) => piece.kind === "fan" || piece.kind === "bill");
  const items: CashPileBox[] = [];

  const bagSize = {
    width: PIECE_SIZE.bag.width * scale,
    height: PIECE_SIZE.bag.height * scale,
  };
  const stackSize = {
    width: PIECE_SIZE.stack.width * scale,
    height: PIECE_SIZE.stack.height * scale,
  };

  const bagStep = bagSize.width * 0.64;
  bags.forEach((piece, index) => {
    items.push({
      kind: piece.kind,
      src: piece.src,
      left: 6 * scale + index * bagStep,
      bottom: (stacks.length > 0 || loose.length > 0 ? 36 : 8) * scale,
      width: bagSize.width,
      height: bagSize.height,
      z: 1 + index,
      rot: index % 2 === 0 ? -7 : 6,
    });
  });

  const stackOrigin = bags.length > 0 ? 14 * scale : 8 * scale;
  const stackStep = stackSize.width * 0.68;
  stacks.forEach((piece, index) => {
    items.push({
      kind: piece.kind,
      src: piece.src,
      left: stackOrigin + index * stackStep,
      bottom: 4 * scale + (index % 2) * 2 * scale,
      width: stackSize.width,
      height: stackSize.height,
      z: 10 + index,
      rot: -12 + index * 8,
    });
  });

  loose.forEach((piece, index) => {
    const looseSize = {
      width: PIECE_SIZE[piece.kind].width * scale,
      height: PIECE_SIZE[piece.kind].height * scale,
    };
    const lastStack = items.filter((item) => item.kind === "stack").at(-1);
    const lastBag = items.filter((item) => item.kind === "bag").at(-1);
    const anchor = lastStack ?? lastBag;
    const left = anchor ? anchor.left + anchor.width * 0.58 : 10 * scale;
    items.push({
      kind: piece.kind,
      src: piece.src,
      left: left + index * looseSize.width * 0.62,
      bottom: 2 * scale,
      width: looseSize.width,
      height: looseSize.height,
      z: 20 + index,
      rot: piece.kind === "fan" ? 8 : -10,
    });
  });

  const width = Math.max(72 * scale, ...items.map((item) => item.left + item.width + 6 * scale), 72 * scale);
  const height = Math.max(56 * scale, ...items.map((item) => item.bottom + item.height + 4 * scale), 56 * scale);
  return { width, height, items };
}
