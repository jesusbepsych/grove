export const MIN_HOUR_PX = 40;
export const BASE_HOUR_PX = 52;
export const MIN_FONT_PX = 11;
export const COMPOSITE_LINE_PX = 28;
export const COMPOSITE_PAD_PX = 10;
export const STACK_BLOCK_MIN_PX = 28;

export type HourBlock = {
  start: number;
  end: number;
  contentHeight: number;
};

export function compositeContentHeight(visibleCount: number, hiddenCount: number): number {
  const lines = Math.max(1, visibleCount) + (hiddenCount > 0 ? 1 : 0);
  return Math.max(STACK_BLOCK_MIN_PX, COMPOSITE_PAD_PX + lines * COMPOSITE_LINE_PX);
}

export function hourRowHeights(
  startHour: number,
  endHour: number,
  blocks: HourBlock[],
  basePx = BASE_HOUR_PX,
): number[] {
  const count = Math.max(0, endHour - startHour);
  const floor = Math.max(MIN_HOUR_PX, basePx);
  const heights = Array.from({ length: count }, () => floor);

  for (let pass = 0; pass < 10; pass += 1) {
    let grew = false;
    for (const block of blocks) {
      const top = minutesToOffset(block.start, startHour, heights);
      const bottom = minutesToOffset(Math.max(block.end, block.start + 1), startHour, heights);
      const span = Math.max(1, bottom - top);
      if (block.contentHeight <= span + 0.5) continue;
      const extra = block.contentHeight - span;
      const indexes = hoursSpanned(block.start, block.end, startHour, endHour);
      if (!indexes.length) continue;
      const share = extra / indexes.length;
      for (const index of indexes) heights[index] = (heights[index] ?? floor) + share;
      grew = true;
    }
    if (!grew) break;
  }

  return heights.map((height) => Math.max(MIN_HOUR_PX, height));
}

export function minutesToOffset(minutes: number, startHour: number, heights: number[]): number {
  const windowStart = startHour * 60;
  const windowEnd = windowStart + heights.length * 60;
  const clamped = Math.min(windowEnd, Math.max(windowStart, minutes));
  let remaining = clamped - windowStart;
  let offset = 0;
  for (const height of heights) {
    if (remaining >= 60) {
      offset += height;
      remaining -= 60;
      continue;
    }
    offset += (remaining / 60) * height;
    break;
  }
  return offset;
}

export function totalHourHeight(heights: number[]): number {
  return heights.reduce((sum, height) => sum + height, 0);
}

export function hourOffset(index: number, heights: number[]): number {
  let offset = 0;
  for (let i = 0; i < index; i += 1) offset += heights[i] ?? 0;
  return offset;
}

export function hoursSpanned(start: number, end: number, startHour: number, endHour: number): number[] {
  const first = Math.max(startHour, Math.floor(start / 60));
  const lastMinute = Math.max(start, end - 0.001);
  const last = Math.min(endHour - 1, Math.floor(lastMinute / 60));
  const indexes: number[] = [];
  for (let hour = first; hour <= last; hour += 1) indexes.push(hour - startHour);
  return indexes;
}
