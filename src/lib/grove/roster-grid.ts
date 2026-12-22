import { botDescriptorText } from "./bot-descriptor.ts";
import { nextRoutineMinutes, stageFor, stageRank } from "./model.ts";
import type { Bot } from "./types.ts";

export const ROSTER_THREE_COL_MIN = 1400;
export const ROSTER_TWO_COL_MIN = 1000;

export type RosterSortKey = "stage" | "next-run" | "name";

export const ROSTER_DETAIL_STATS = ["Stage", "Age", "Routines"] as const;

export const ROUTINE_TIME_ROW_PX = 44;

export function timerBadgeText(countdown: string): string {
  if (countdown === "Manual") return "Manual";
  return countdown === "Now" ? "next in now" : `next in ${countdown}`;
}

export function runsBadgeCount(count: number): number {
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

export function runsBadgeUnit(count: number): "Run" | "Runs" {
  return runsBadgeCount(count) === 1 ? "Run" : "Runs";
}

export function runsBadgeText(count: number): string {
  const n = runsBadgeCount(count);
  return `${n} ${runsBadgeUnit(n)}`;
}

export function runsBadgeAriaLabel(count: number): string {
  const n = runsBadgeCount(count);
  return n === 1 ? "1 run completed" : `${n} runs completed`;
}

export function sessionsBadgeUnit(count: number): "Session" | "Sessions" {
  return runsBadgeCount(count) === 1 ? "Session" : "Sessions";
}

export function sessionsBadgeText(count: number): string {
  const n = runsBadgeCount(count);
  return `${n} ${sessionsBadgeUnit(n)}`;
}

export function sessionsBadgeAriaLabel(count: number): string {
  const n = runsBadgeCount(count);
  return n === 1 ? "1 manual session" : `${n} manual sessions`;
}

export function activityBadgeCount(bot: Pick<Bot, "manualOnly" | "manualRunCount" | "routinesCompleted" | "live" | "routines">): number {
  const manualOnly = bot.manualOnly === true || (bot.live === true && bot.routines.length === 0);
  return runsBadgeCount(manualOnly ? (bot.manualRunCount ?? 0) : (bot.routinesCompleted ?? 0));
}

export function rosterRoutineCount(bot: Pick<Bot, "routines">): number {
  return bot.routines.length;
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

  return Array.from({ length: total }, (_, index) => ({
    index,
    row: Math.floor(index / cols) + 1,
    column: (index % cols) + 1,
    columnSpan: 1,
    expanded: expanded === index,
  }));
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
  return [bot.name, bot.role, botDescriptorText(bot), ...bot.routines.map((routine) => routine.title)]
    .join(" ")
    .toLowerCase();
}
