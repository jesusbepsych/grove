import { ROLE_BLURB, nextRoutineMinutes, stageFor, stageRank } from "./model.ts";
import type { Bot } from "./types.ts";

export const ROSTER_THREE_COL_MIN = 1400;
export const ROSTER_TWO_COL_MIN = 1000;

export type RosterSortKey = "stage" | "next-run" | "name";

export const ROSTER_DETAIL_STATS = ["Stage", "Age"] as const;

export function timerBadgeText(countdown: string): string {
  return countdown === "Now" ? "next in now" : `next in ${countdown}`;
}

export type RosterPlacement = {
  index: number;
  row: number;
  column: number;
  columnSpan: number;
  expanded: boolean;
};

export function rosterColumnCount(width: number): 1 | 2 | 3 {
  if (!Number.isFinite(width) || width < ROSTER_TWO_COL_MIN) return 1;
  if (width < ROSTER_THREE_COL_MIN) return 2;
  return 3;
}

export function rosterGridPlacement(
  count: number,
  expandedIndex: number | null,
  columns: number,
): RosterPlacement[] {
  const cols = Math.max(1, Math.floor(columns) || 1);
  const total = Math.max(0, Math.floor(count) || 0);
  const expanded =
    expandedIndex == null || expandedIndex < 0 || expandedIndex >= total ? null : expandedIndex;

  if (expanded == null || cols === 1) {
    return Array.from({ length: total }, (_, index) => ({
      index,
      row: Math.floor(index / cols) + 1,
      column: (index % cols) + 1,
      columnSpan: expanded === index ? cols : 1,
      expanded: expanded === index,
    }));
  }

  const rowStart = Math.floor(expanded / cols) * cols;
  const rowEnd = Math.min(rowStart + cols, total);
  const before = range(0, rowStart);
  const row = range(rowStart, rowEnd).filter((index) => index !== expanded);
  const after = range(rowEnd, total);
  const packed = [...row, ...after];
  const fill = packed.slice(0, cols);
  const rest = packed.slice(cols);

  const placements: RosterPlacement[] = Array.from({ length: total }, (_, index) => ({
    index,
    row: 1,
    column: 1,
    columnSpan: 1,
    expanded: false,
  }));

  let nextRow = 1;
  nextRow = placePacked(placements, before, cols, nextRow);
  nextRow = placePacked(placements, fill, cols, nextRow);

  placements[expanded] = {
    index: expanded,
    row: nextRow,
    column: 1,
    columnSpan: cols,
    expanded: true,
  };
  nextRow += 1;
  placePacked(placements, rest, cols, nextRow);
  return placements;
}

export function rosterRowsArePacked(placements: RosterPlacement[], columns: number): boolean {
  if (placements.length === 0) return true;
  const cols = Math.max(1, columns);
  const byRow = new Map<number, RosterPlacement[]>();
  for (const cell of placements) {
    const list = byRow.get(cell.row) ?? [];
    list.push(cell);
    byRow.set(cell.row, list);
  }
  const rows = [...byRow.keys()].sort((a, b) => a - b);
  if (rows[0] !== 1) return false;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i] !== i + 1) return false;
    const cells = (byRow.get(rows[i]!) ?? []).sort((a, b) => a.column - b.column);
    const expanded = cells.filter((cell) => cell.expanded);
    if (expanded.length) {
      if (cells.length !== 1 || expanded[0]!.column !== 1 || expanded[0]!.columnSpan !== cols) return false;
      continue;
    }
    if (cells.some((cell, index) => cell.column !== index + 1 || cell.columnSpan !== 1)) return false;
    const last = i === rows.length - 1;
    if (!last && cells.length !== cols) return false;
    if (cells.length > cols) return false;
  }
  return true;
}

export function filterRoster(bots: Bot[], query: string): Bot[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return bots;
  return bots.filter((bot) => rosterSearchText(bot).includes(needle));
}

export function sortRoster(bots: Bot[], key: RosterSortKey, now: Date): Bot[] {
  const copy = [...bots];
  copy.sort((left, right) => {
    if (key === "name") return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
    if (key === "stage") {
      const delta = stageRank(stageFor(right.createdAt, now)) - stageRank(stageFor(left.createdAt, now));
      return delta || left.name.localeCompare(right.name);
    }
    const leftNext = nextRoutineMinutes(left, now);
    const rightNext = nextRoutineMinutes(right, now);
    if (leftNext == null && rightNext == null) return left.name.localeCompare(right.name);
    if (leftNext == null) return 1;
    if (rightNext == null) return -1;
    return leftNext - rightNext || left.name.localeCompare(right.name);
  });
  return copy;
}

function rosterSearchText(bot: Bot): string {
  return [bot.name, bot.role, ROLE_BLURB[bot.role], ...bot.routines.map((routine) => routine.title)]
    .join(" ")
    .toLowerCase();
}

function range(start: number, end: number): number[] {
  const items: number[] = [];
  for (let index = start; index < end; index += 1) items.push(index);
  return items;
}

function placePacked(
  placements: RosterPlacement[],
  indexes: number[],
  columns: number,
  startRow: number,
): number {
  if (indexes.length === 0) return startRow;
  indexes.forEach((index, offset) => {
    placements[index] = {
      index,
      row: startRow + Math.floor(offset / columns),
      column: (offset % columns) + 1,
      columnSpan: 1,
      expanded: false,
    };
  });
  return startRow + Math.ceil(indexes.length / columns);
}
