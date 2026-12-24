export const TIME_GUTTER_PX = 52;
export const DAY_COLUMN_COUNT = 7;
export const BLOCK_EDGE_GUTTER_PX = 2;
export const BOT_AVATAR_PX = 16;
export const BOT_AVATAR_GAP_PX = 4;
export const BOT_AVATAR_VISIBLE_CAP = 3;
export const MIN_BOT_AVATARS_BEFORE_CLIP = 2;
export const TWO_AVATAR_MIN_PX = BOT_AVATAR_PX * MIN_BOT_AVATARS_BEFORE_CLIP + BOT_AVATAR_GAP_PX;
export const MIN_DAY_COLUMN_PX = 72;

export type WeekGridMetrics = {
  gridWidth: number;
  gutterPx: number;
  columnWidth: number;
  blockWidth: number;
  blockLeft: number;
};

export type BotAvatarLayout = {
  avatarCount: number;
  overflowCount: number;
};

export function weekGridMetrics(gridWidth: number, gutterPx = TIME_GUTTER_PX, dayCount = DAY_COLUMN_COUNT): WeekGridMetrics {
  const safeGrid = Number.isFinite(gridWidth) ? Math.max(0, gridWidth) : 0;
  const gutter = Number.isFinite(gutterPx) ? Math.max(0, gutterPx) : TIME_GUTTER_PX;
  const daysWidth = Math.max(0, safeGrid - gutter);
  const columns = Number.isFinite(dayCount) && dayCount > 0 ? Math.floor(dayCount) : DAY_COLUMN_COUNT;
  const columnWidth = daysWidth / columns;
  const blockWidth = Math.max(0, columnWidth - BLOCK_EDGE_GUTTER_PX * 2);
  return {
    gridWidth: safeGrid,
    gutterPx: gutter,
    columnWidth,
    blockWidth,
    blockLeft: BLOCK_EDGE_GUTTER_PX,
  };
}

export function readWeekGridMetrics(grid: HTMLElement): WeekGridMetrics {
  const gridWidth = grid.clientWidth || grid.getBoundingClientRect().width;
  const gutter = grid.querySelector<HTMLElement>("[data-time-gutter]");
  const gutterPx = gutter ? gutter.clientWidth || gutter.getBoundingClientRect().width : TIME_GUTTER_PX;
  const firstColumn = grid.querySelector<HTMLElement>("[data-day-column]");
  const measured = weekGridMetrics(gridWidth, gutterPx);
  if (!firstColumn) return measured;
  const borderLeft = Number.parseFloat(getComputedStyle(firstColumn).borderLeftWidth) || 0;
  const columnWidth = Math.max(0, firstColumn.getBoundingClientRect().width - borderLeft);
  if (!(columnWidth > 0)) return measured;
  return {
    ...measured,
    columnWidth,
    blockWidth: Math.max(0, columnWidth - BLOCK_EDGE_GUTTER_PX * 2),
  };
}

export function blockFitsDayColumn(
  block: { left: number; right: number },
  column: { left: number; right: number },
  gutterPx = BLOCK_EDGE_GUTTER_PX,
): boolean {
  return block.left >= column.left + gutterPx - 0.5 && block.right <= column.right - gutterPx + 0.5;
}

export function botAvatarLayout(runCount: number, cap = BOT_AVATAR_VISIBLE_CAP): BotAvatarLayout {
  const runs = Number.isFinite(runCount) ? Math.max(0, Math.floor(runCount)) : 0;
  const visibleCap = Math.max(1, Math.floor(cap) || BOT_AVATAR_VISIBLE_CAP);
  if (runs <= visibleCap) return { avatarCount: runs, overflowCount: 0 };
  return { avatarCount: visibleCap, overflowCount: runs - visibleCap };
}

export function botLineLabel(names: string[], runCount: number): string {
  const runs = Number.isFinite(runCount) ? Math.max(0, Math.floor(runCount)) : 0;
  const noun = runs === 1 ? "bot run" : "bot runs";
  const listed = names.map((name) => name.trim()).filter(Boolean).join(", ");
  return listed ? `${runs} ${noun}: ${listed}` : `${runs} ${noun}`;
}

export function botLineFitsTwoAvatars(blockWidth: number): boolean {
  return Number.isFinite(blockWidth) && blockWidth >= TWO_AVATAR_MIN_PX;
}

export function clusterLineCountForWidth(lineCount: number, _blockWidth: number): number {
  return Math.max(0, Math.floor(lineCount));
}
