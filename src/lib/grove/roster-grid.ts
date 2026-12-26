import { botDescriptorText } from "./bot-descriptor.ts";
import { nextRoutineMinutes, sampleRunCount, stageFor, stageRank } from "./model.ts";
import type { Bot } from "./types.ts";

export const ROSTER_THREE_COL_MIN = 1400;
export const ROSTER_TWO_COL_MIN = 1000;

export type RosterSortKey = "stage" | "next-run" | "name" | "runs";

export const DEFAULT_ROSTER_SORT: RosterSortKey = "name";

export const ROSTER_SORT_STORAGE_KEY = "grove-roster-sort";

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

export function rosterDisplayedCount(
  bot: Pick<Bot, "id" | "manualOnly" | "manualRunCount" | "routinesCompleted" | "live" | "routines">,
  showSampleCounts = false,
): number {
  if (bot.live !== true && showSampleCounts) return runsBadgeCount(sampleRunCount(bot as Bot));
  return activityBadgeCount(bot);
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

export function isRosterSortKey(value: unknown): value is RosterSortKey {
  return value === "stage" || value === "next-run" || value === "name" || value === "runs";
}

export function readRosterSort(
  storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
): RosterSortKey {
  try {
    const raw = storage?.getItem(ROSTER_SORT_STORAGE_KEY);
    return isRosterSortKey(raw) ? raw : DEFAULT_ROSTER_SORT;
  } catch {
    return DEFAULT_ROSTER_SORT;
  }
}

export function writeRosterSort(
  key: RosterSortKey,
  storage: Pick<Storage, "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
): void {
  try {
    storage?.setItem(ROSTER_SORT_STORAGE_KEY, key);
  } catch {
    // Keep the in-memory sort for this session if storage is blocked.
  }
}

export function compareRosterRuns(left: Bot, right: Bot, showSampleCounts = false): number {
  const delta = rosterDisplayedCount(right, showSampleCounts) - rosterDisplayedCount(left, showSampleCounts);
  return delta || left.name.localeCompare(right.name);
}

export function sortRoster(bots: Bot[], key: RosterSortKey, now: Date, showSampleCounts = false): Bot[] {
  const copy = [...bots];
  copy.sort((left, right) => {
    if (key === "name") return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
    if (key === "stage") {
      const delta = stageRank(stageFor(right.createdAt, now)) - stageRank(stageFor(left.createdAt, now));
      return delta || left.name.localeCompare(right.name);
    }
    if (key === "runs") return compareRosterRuns(left, right, showSampleCounts);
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
