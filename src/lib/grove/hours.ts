export const GRID_START_HOUR = 6;
export const GRID_END_HOUR = 23;
export const MIN_HOUR_PX = 40;
export const MAX_HOUR_PX = 56;
export const BASE_HOUR_PX = 40;
export const MIN_FONT_PX = 11;
export const LINE_PX = 18;
export const BLOCK_PAD_Y_PX = 4;
export const BLOCK_GAP_PX = 2;
export const BLOCK_OVERFLOW_PX = 8;
export const MAX_VISIBLE_LINES = 2;
export const STACK_BLOCK_MIN_PX = 18;
export const SINGLE_LINE_BLOCK_PX = BLOCK_PAD_Y_PX * 2 + LINE_PX;
export const MAX_CLUSTER_BLOCK_PX = 56;
export const EVENT_TIME_MIN_PX = 42;
export const EVENT_LOCATION_MIN_PX = 72;
export const COMPANION_CHIP_PX = SINGLE_LINE_BLOCK_PX;

export type HourBlock = {
  start: number;
  end: number;
  contentHeight: number;
};

export function compositeContentHeight(visibleCount: number, hiddenCount: number): number {
  const visible = Math.min(MAX_VISIBLE_LINES, Math.max(1, visibleCount));
  const lines = visible + (hiddenCount > 0 ? 1 : 0);
  return Math.max(STACK_BLOCK_MIN_PX, BLOCK_PAD_Y_PX * 2 + lines * LINE_PX);
}

export function clusterContentHeight(lineCount: number): number {
  const lines = Math.max(1, Math.floor(lineCount) || 1);
  return Math.max(SINGLE_LINE_BLOCK_PX, lines * LINE_PX + BLOCK_PAD_Y_PX * 2);
}

export function clusterBlockHeight(_durationPx: number, contentPx: number): number {
  return Math.min(MAX_CLUSTER_BLOCK_PX, Math.max(SINGLE_LINE_BLOCK_PX, contentPx));
}

export function titleLineBudget(blockHeight: number): 1 | 2 {
  const inner = blockHeight - BLOCK_PAD_Y_PX * 2;
  return inner >= LINE_PX + 14 ? 2 : 1;
}

export function fitCompositeLines(lineCount: number, blockHeight: number) {
  const inner = Math.max(LINE_PX, blockHeight - BLOCK_PAD_Y_PX * 2);
  const maxLines = Math.max(1, Math.floor((inner + 0.01) / LINE_PX));
  const canWrap = titleLineBudget(blockHeight) === 2;
  if (lineCount <= 1) {
    return {
      visibleCount: Math.max(0, lineCount),
      hiddenCount: 0,
      wrapTitle: lineCount === 1 && canWrap,
    };
  }
  if (lineCount <= Math.min(MAX_VISIBLE_LINES, maxLines)) {
    return {
      visibleCount: lineCount,
      hiddenCount: 0,
      wrapTitle: canWrap,
    };
  }
  const visibleCount =
    maxLines >= 3 ? Math.min(MAX_VISIBLE_LINES, lineCount) : Math.max(1, Math.min(MAX_VISIBLE_LINES, maxLines - 1));
  return {
    visibleCount,
    hiddenCount: Math.max(0, lineCount - visibleCount),
    wrapTitle: canWrap,
  };
}

export function blockHeightFor(durationPx: number, contentHeight: number, short = false): number {
  if (short) return STACK_BLOCK_MIN_PX;
  return clusterBlockHeight(durationPx, contentHeight);
}

export function uniformHourHeights(
  startHour: number,
  endHour: number,
  px = BASE_HOUR_PX,
): number[] {
  const count = Math.max(0, endHour - startHour);
  const height = Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, px));
  return Array.from({ length: count }, () => height);
}

export function timedEventBlockHeight(
  start: number,
  end: number,
  startHour: number,
  heights: number[],
): number {
  const span = minutesToOffset(end, startHour, heights) - minutesToOffset(start, startHour, heights);
  return Math.max(SINGLE_LINE_BLOCK_PX, span);
}

export function eventTitleLineClamp(blockHeight: number): 1 | 2 | 3 {
  if (blockHeight >= EVENT_LOCATION_MIN_PX) return 3;
  if (blockHeight >= EVENT_TIME_MIN_PX) return 2;
  return 1;
}

export function eventShowsTime(blockHeight: number): boolean {
  return blockHeight >= EVENT_TIME_MIN_PX;
}

export function eventShowsLocation(blockHeight: number): boolean {
  return blockHeight >= EVENT_LOCATION_MIN_PX;
}

export function hourRowHeights(
  startHour: number,
  endHour: number,
  blocks: HourBlock[] = [],
  basePx = BASE_HOUR_PX,
): number[] {
  const count = Math.max(0, endHour - startHour);
  const floor = Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, basePx));
  const heights = Array.from({ length: count }, () => floor);

  for (const block of blocks) {
    const needed = Math.min(MAX_HOUR_PX, Math.max(floor, block.contentHeight));
    if (needed <= floor) continue;
    const startIndex = Math.floor(block.start / 60) - startHour;
    if (startIndex < 0 || startIndex >= heights.length) continue;
    heights[startIndex] = Math.min(MAX_HOUR_PX, Math.max(heights[startIndex] ?? floor, needed));
  }

  return heights.map((height) => Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, height)));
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
