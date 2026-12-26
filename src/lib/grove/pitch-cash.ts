/** One pile of notes. Conversion uses this with CONVERSION_COUNT. */
export const PILE_VALUE = 200;
/** Piles gathered into a tied bag at this count. */
export const CONVERSION_COUNT = 5;

export const CONVERSION_THRESHOLD = PILE_VALUE * CONVERSION_COUNT;
export const MAX_PILE_COUNT = CONVERSION_COUNT - 1;

export const PILE_FOOTPRINT = { width: 40, height: 18 } as const;
export const PILE_GAP = 6;
export const PILE_COMPACT_FOOTPRINT = { width: 32, height: 14 } as const;
export const PILE_COMPACT_OVERLAP = 4;
export const EMPTY_FOLD = { width: 26, height: 10, rotate: 4 } as const;

export const BAG_NECK = 14;
export const BAG_HEIGHT_MIN = 40;
export const BAG_HEIGHT_MAX = 56;
export const BAG_TIE_CINCH = 3;
export const BAG_TIE_BELOW_NECK = 8;
export const BAG_TIE_TAIL = 6;
export const BAG_TAG = { width: 26, height: 14, thread: 6, font: 9 } as const;

export const CASH_FILL = "#f0e3c6";
export const CASH_TOP_EDGE = "#fdf6e4";
export const CASH_OUTLINE = "#5a4530";
/** Pile bills override the cream spec fill so heaps read as US cash. */
export const BILL_FACE = "#6f9a6c";
export const BILL_FACE_LIGHT = "#7fa77a";
export const BILL_FACE_DARK = "#5f8a5c";
export const BILL_PANEL = "#c9dcc0";
export const BILL_INK = "#3f6a45";
export const BILL_EDGE = "#f3ead6";
export const BILL_BAND = "#efe2c4";
export const BAG_FILL = "#b08a67";
export const BAG_SHADOW = "#8a6b45";
export const TAG_FILL = "#f4e9d6";
export const TAG_OUTLINE = "#b99b78";
export const CHALK_AMOUNT = "#f4e9d6";

export const TIE_BAND = {
  draft: "#8a7a66",
  sent: "#c9a978",
  paid: "#3f6b63",
  overdue: "#b06a4a",
} as const;

export type PitchCashStatus = keyof typeof TIE_BAND;
export type PitchCashKind = "empty" | "piles" | "bag" | "mixed";
export type BagTier = 1 | 2 | 3 | 4 | 5;
export type TieCondition = "plain" | "tight" | "frayed" | "loose";
export type CashViewport = "desktop" | "compact" | "tile";

export type PitchCashLayout = {
  viewport: CashViewport;
  pileWidth: number;
  pileHeight: number;
  pileGap: number;
  pileOverlap: number;
  bagWidth: number;
  bagHeight: number;
  bagTier: BagTier | null;
  visualTier: BagTier | null;
  scale: number;
  lineWeight: number;
  tagAboveTie: boolean;
};

export type PitchCashModel = {
  amount: number;
  kind: PitchCashKind;
  pileCount: number;
  bagCount: number;
  bagTier: BagTier | null;
  tagValue: string | null;
  layout: PitchCashLayout;
};

function money(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount * 100) / 100;
}

/** Derived bag-tier ceilings. T1 starts at the conversion threshold. */
export function bagTierCeiling(tier: BagTier): number {
  if (tier === 1) return CONVERSION_THRESHOLD + PILE_VALUE * 2.5;
  if (tier === 2) return CONVERSION_THRESHOLD + PILE_VALUE * CONVERSION_COUNT;
  if (tier === 3) return CONVERSION_THRESHOLD + PILE_VALUE * CONVERSION_COUNT * 2;
  if (tier === 4) return CONVERSION_THRESHOLD + PILE_VALUE * CONVERSION_COUNT * 3;
  return Number.POSITIVE_INFINITY;
}

export function bagTierFloor(tier: BagTier): number {
  if (tier === 1) return CONVERSION_THRESHOLD;
  return bagTierCeiling((tier - 1) as BagTier);
}

export function bagTierForAmount(amount: number): BagTier | null {
  const dollars = money(amount);
  if (dollars < CONVERSION_THRESHOLD) return null;
  for (const tier of [1, 2, 3, 4] as const) {
    if (dollars < bagTierCeiling(tier)) return tier;
  }
  return 5;
}

export function bagBellyWidth(tier: BagTier): number {
  const widths: Record<BagTier, number> = { 1: 34, 2: 42, 3: 50, 4: 60, 5: 70 };
  return widths[tier];
}

export function bagHeight(tier: BagTier): number {
  const span = BAG_HEIGHT_MAX - BAG_HEIGHT_MIN;
  return BAG_HEIGHT_MIN + ((tier - 1) / 4) * span;
}

export function bagBaseRadius(tier: BagTier): number {
  if (tier <= 2) return 6;
  return 6 - ((tier - 2) / 3) * 4;
}

export function cashUnitCount(amount: number): number {
  const dollars = money(amount);
  if (dollars <= 0) return 0;
  return Math.max(1, Math.floor(dollars / PILE_VALUE));
}

export function bagCountForAmount(amount: number): number {
  return Math.floor(cashUnitCount(amount) / CONVERSION_COUNT);
}

export function pileCountForAmount(amount: number): number {
  const units = cashUnitCount(amount);
  if (units <= 0) return 0;
  return units % CONVERSION_COUNT;
}

export function cashKindForAmount(amount: number): PitchCashKind {
  const bags = bagCountForAmount(amount);
  const piles = pileCountForAmount(amount);
  if (bags <= 0 && piles <= 0) return "empty";
  if (bags <= 0) return "piles";
  if (piles <= 0) return "bag";
  return "mixed";
}

export function cashViewportForWidth(width: number): CashViewport {
  if (width < 640) return "tile";
  if (width < 900) return "compact";
  return "desktop";
}

export function droppedBagTier(tier: BagTier): BagTier {
  return (tier === 1 ? 1 : ((tier - 1) as BagTier));
}

export function layoutPitchCash(amount: number, viewport: CashViewport = "desktop"): PitchCashLayout {
  const kind = cashKindForAmount(amount);
  const bagCount = bagCountForAmount(amount);
  const bagTier = bagCount > 0 ? (1 as BagTier) : null;
  const visualTier = bagTier && viewport !== "desktop" ? droppedBagTier(bagTier) : bagTier;
  const compact = viewport !== "desktop";
  const pile = compact ? PILE_COMPACT_FOOTPRINT : PILE_FOOTPRINT;
  const pileCount = pileCountForAmount(amount);
  return {
    viewport,
    pileWidth: pile.width,
    pileHeight: pile.height,
    pileGap: compact ? 0 : PILE_GAP,
    pileOverlap: 0,
    bagWidth: visualTier ? bagBellyWidth(visualTier) : 0,
    bagHeight: bagTier ? bagHeight(bagTier) : 0,
    bagTier,
    visualTier,
    scale: viewport === "tile" ? 0.6 : 1,
    lineWeight: viewport === "tile" ? 1.2 : 1,
    tagAboveTie: viewport === "tile",
  };
}

export function formatCashTag(amount: number): string {
  const dollars = money(amount);
  const full = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(dollars) ? 0 : 2,
    minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2,
  }).format(dollars);
  if (cashTagFits(full)) return full;
  return compactCashTag(dollars);
}

export function cashTagFits(label: string): boolean {
  return label.length <= 5;
}

export function compactCashTag(amount: number): string {
  const thousands = money(amount) / 1000;
  const rounded = Math.round(thousands * 10) / 10;
  return Number.isInteger(rounded) ? `$${rounded}k` : `$${rounded.toFixed(1)}k`;
}

export function formatChalkAmount(amount: number): string {
  const dollars = money(amount);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(dollars);
}

export function formatUsd(amount: number): string {
  return formatChalkAmount(amount);
}

export function spokenDollars(amount: number): string {
  const dollars = money(amount);
  if (Number.isInteger(dollars)) return `${dollars} dollars`;
  return `${dollars.toFixed(2)} dollars`;
}

export function pitchCashModel(amount: number, viewport: CashViewport = "desktop"): PitchCashModel {
  const dollars = money(amount);
  const kind = cashKindForAmount(dollars);
  const pileCount = pileCountForAmount(dollars);
  const bagCount = bagCountForAmount(dollars);
  const bagTier = bagCount > 0 ? (1 as BagTier) : null;
  return {
    amount: dollars,
    kind,
    pileCount,
    bagCount,
    bagTier,
    tagValue: bagCount > 0 ? formatCashTag(dollars) : null,
    layout: layoutPitchCash(dollars, viewport),
  };
}

export function tieConditionForStatus(status: PitchCashStatus): TieCondition {
  if (status === "paid") return "tight";
  if (status === "sent") return "frayed";
  if (status === "overdue") return "loose";
  return "plain";
}

export function pitchAriaLabel(input: {
  pitch: number;
  name: string;
  amount: number;
  status: PitchCashStatus;
  invoiceCount: number;
}): string {
  const invoices = input.invoiceCount === 1 ? "1 invoice" : `${input.invoiceCount} invoices`;
  return `Pitch ${input.pitch}, ${input.name}, ${spokenDollars(input.amount)}, ${input.status}, ${invoices}`;
}

export function pileScatterDeg(pileIndex: number, noteIndex: number): number {
  const seeds = [6, 8, 10, 7, 9];
  const sign = (pileIndex + noteIndex) % 2 === 0 ? -1 : 1;
  return sign * seeds[(pileIndex + noteIndex) % seeds.length]!;
}

export function pileNoteCount(pileIndex: number): number {
  return 4 + (pileIndex % 2);
}

export function oldestPileShade(): number {
  return 0.92;
}
