import {
  bagCountForAmount,
  layoutPitchCash,
  pileCountForAmount,
  type CashViewport,
} from "./pitch-cash.ts";

export const MAX_CASH_IN_ROW = 3;

export type CashClusterKind = "pile" | "bag";

export type CashClusterItem = {
  id: string;
  kind: CashClusterKind;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  footY: number;
  zIndex: number;
  oldest: boolean;
  tagged: boolean;
};

export type CashClusterLayout = {
  seed: string;
  viewport: CashViewport;
  width: number;
  height: number;
  items: CashClusterItem[];
};

type Slot = { x: number; y: number };

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cashClusterStage(viewport: CashViewport): { width: number; height: number } {
  if (viewport === "tile") return { width: 50, height: 46 };
  if (viewport === "compact") return { width: 168, height: 92 };
  return { width: 196, height: 108 };
}

function itemSize(
  kind: CashClusterKind,
  viewport: CashViewport,
): { width: number; height: number } {
  const layout = layoutPitchCash(kind === "bag" ? 1000 : 200, viewport);
  const scale = layout.scale;
  if (kind === "bag") {
    const tagSide = layout.tagAboveTie ? 0 : 38;
    const padTop = layout.tagAboveTie ? 26 : 8;
    return {
      width: (layout.bagWidth + tagSide + 10) * scale,
      height: (layout.bagHeight + padTop + 10) * scale,
    };
  }
  return {
    width: layout.pileWidth * scale,
    height: layout.pileHeight * scale,
  };
}

function patternSlots(count: number, rand: () => number): Slot[] {
  if (count <= 0) return [];
  if (count === 1) return [{ x: 0.5, y: 0.62 }];
  const pattern = Math.floor(rand() * 4);
  if (count === 2) {
    if (pattern % 2 === 0) return [{ x: 0.38, y: 0.7 }, { x: 0.62, y: 0.58 }];
    return [{ x: 0.5, y: 0.42 }, { x: 0.52, y: 0.74 }];
  }
  if (count === 3) {
    if (pattern === 0) return [{ x: 0.5, y: 0.38 }, { x: 0.34, y: 0.72 }, { x: 0.66, y: 0.72 }];
    if (pattern === 1) return [{ x: 0.32, y: 0.7 }, { x: 0.5, y: 0.58 }, { x: 0.68, y: 0.7 }];
    if (pattern === 2) return [{ x: 0.4, y: 0.4 }, { x: 0.42, y: 0.72 }, { x: 0.66, y: 0.64 }];
    return [{ x: 0.34, y: 0.5 }, { x: 0.58, y: 0.42 }, { x: 0.5, y: 0.76 }];
  }

  const slots: Slot[] = [];
  const rows = Math.ceil(count / MAX_CASH_IN_ROW);
  let remaining = count;
  for (let row = 0; row < rows; row += 1) {
    const inRow = Math.min(MAX_CASH_IN_ROW, remaining);
    remaining -= inRow;
    const y = 0.34 + row * (0.5 / Math.max(rows - 1, 1));
    const stagger = (row % 2 === 0 ? -1 : 1) * (0.04 + rand() * 0.05);
    for (let col = 0; col < inRow; col += 1) {
      const span = inRow === 1 ? 0 : 0.28;
      const x = 0.5 + (col - (inRow - 1) / 2) * span + stagger;
      const stack = pattern >= 2 && col === 1 && row < rows - 1 && rand() > 0.45;
      slots.push({ x, y: stack ? y - 0.16 : y });
    }
  }
  return slots;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cashItemsInHorizontalLine(items: CashClusterItem[], ySlop = 8): number {
  let longest = 0;
  for (const item of items) {
    const row = items
      .filter((other) => Math.abs(other.footY - item.footY) <= ySlop)
      .sort((a, b) => a.x - b.x);
    let run = 1;
    longest = Math.max(longest, run);
    for (let i = 1; i < row.length; i += 1) {
      const prev = row[i - 1]!;
      const next = row[i]!;
      const gap = next.x - (prev.x + prev.width);
      if (gap <= Math.max(prev.width, next.width) * 0.55) {
        run += 1;
        longest = Math.max(longest, run);
      } else {
        run = 1;
      }
    }
  }
  return longest;
}

export function layoutCashCluster(input: {
  amount: number;
  seed: string;
  viewport?: CashViewport;
}): CashClusterLayout {
  const viewport = input.viewport ?? "desktop";
  const stage = cashClusterStage(viewport);
  const bagCount = bagCountForAmount(input.amount);
  const pileCount = pileCountForAmount(input.amount);
  const rand = mulberry32(hashSeed(`${input.seed}:${viewport}:${bagCount}:${pileCount}`));
  const kinds: CashClusterKind[] = [
    ...Array.from({ length: bagCount }, () => "bag" as const),
    ...Array.from({ length: pileCount }, () => "pile" as const),
  ];
  const slots = patternSlots(kinds.length, rand);
  const items: CashClusterItem[] = kinds.map((kind, index) => {
    const size = itemSize(kind, viewport);
    const slot = slots[index] ?? { x: 0.5, y: 0.6 };
    const jitterX = (rand() - 0.5) * stage.width * 0.04;
    const jitterY = (rand() - 0.5) * stage.height * 0.04;
    const maxX = Math.max(0, stage.width - size.width);
    const maxY = Math.max(0, stage.height - size.height);
    const x = clamp(slot.x * stage.width - size.width / 2 + jitterX, 0, maxX);
    const y = clamp(slot.y * stage.height - size.height / 2 + jitterY, 0, maxY);
    return {
      id: `${kind}-${index}`,
      kind,
      index: kind === "bag" ? index : index - bagCount,
      x,
      y,
      width: size.width,
      height: size.height,
      footY: y + size.height,
      zIndex: 0,
      oldest: kind === "pile" && index - bagCount === 0,
      tagged: kind === "bag" && index === bagCount - 1,
    };
  });
  separateClusterItems(items, stage);
  for (const item of items) {
    item.footY = item.y + item.height;
    item.zIndex = Math.round(item.footY * 10);
  }
  items.sort((a, b) => a.footY - b.footY || a.x - b.x);
  return { seed: input.seed, viewport, width: stage.width, height: stage.height, items };
}

function separateClusterItems(
  items: CashClusterItem[],
  stage: { width: number; height: number },
): void {
  for (let pass = 0; pass < 8; pass += 1) {
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i]!;
        const b = items[j]!;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        if (overlapX <= 2 || overlapY <= 2) continue;
        const stacked = Math.abs(a.x - b.x) < Math.min(a.width, b.width) * 0.45;
        if (stacked) {
          const lower = a.footY >= b.footY ? a : b;
          const upper = lower === a ? b : a;
          lower.y = clamp(upper.y + upper.height * 0.42, 0, Math.max(0, stage.height - lower.height));
        } else if (a.x <= b.x) {
          b.x = clamp(a.x + a.width * 0.94, 0, Math.max(0, stage.width - b.width));
        } else {
          a.x = clamp(b.x + b.width * 0.94, 0, Math.max(0, stage.width - a.width));
        }
      }
    }
  }
}
