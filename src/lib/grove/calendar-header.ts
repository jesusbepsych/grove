import { format, parseISO } from "date-fns";
import type { SourceFlags, ViewMode } from "./types";

/** Overall calendar heading: always the viewed month and four-digit year. */
export function calendarHeaderTitle(focus: Date): string {
  return format(focus, "MMMM yyyy");
}

/** Day information panel heading for the selected date. */
export function dayInfoTitle(date: Date): string {
  return format(date, "EEEE, MMM d");
}

export const CALENDAR_VIEWS = ["day", "week", "month"] as const;

/** Header control that opens today’s Day Summary card. */
export const TODAY_SUMMARY_LABEL = "Today’s Summary";

export type SyncDotState = "fresh" | "recent" | "stale" | "offline";

export const SYNC_DOT_COLORS: Record<SyncDotState, string> = {
  fresh: "#0f766e",
  recent: "#8a8a8a",
  stale: "#b45309",
  offline: "#dc2626",
};

const MINUTE_MS = 60_000;
const FIVE_MINUTES_MS = 5 * MINUTE_MS;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function stepperShiftLabels(view: ViewMode): { prev: string; next: string } {
  if (view === "week") return { prev: "Previous week", next: "Next week" };
  if (view === "month") return { prev: "Previous month", next: "Next month" };
  return { prev: "Previous day", next: "Next day" };
}

export function calendarFilterCount(sources: SourceFlags): number {
  return (["bots", "events", "jots"] as const).filter((key) => !sources[key]).length;
}

export function shortRelativeSync(iso: string, now: Date): string | null {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return null;
  const delta = Math.max(0, now.getTime() - date.getTime());
  if (delta < MINUTE_MS) return "just now";
  if (delta < 60 * MINUTE_MS) return `${Math.floor(delta / MINUTE_MS)}m ago`;
  if (delta < DAY_MS) return `${Math.floor(delta / (60 * MINUTE_MS))}h ago`;
  return `${Math.floor(delta / DAY_MS)}d ago`;
}

export function syncDotState(options: {
  lastSyncedAt: string;
  now: Date;
  offline: boolean;
}): SyncDotState {
  if (options.offline) return "offline";
  if (!options.lastSyncedAt) return "recent";
  const date = parseISO(options.lastSyncedAt);
  if (Number.isNaN(date.getTime())) return "recent";
  const delta = Math.max(0, options.now.getTime() - date.getTime());
  if (delta < FIVE_MINUTES_MS) return "fresh";
  if (delta < DAY_MS) return "recent";
  return "stale";
}

export function calendarSyncStatusCopy(options: {
  calendarMode: "live" | "sample";
  lastSyncedAt: string;
  remote: string;
  now: Date;
  syncing: boolean;
  notice: string;
}): string {
  if (options.syncing) return "Syncing…";
  if (options.notice) return options.notice;
  if (options.calendarMode === "sample") return "Sample data";
  if (options.remote === "error") return "Offline";
  if (!options.lastSyncedAt) {
    return options.remote === "pending" ? "Syncing" : "Waiting for first sync";
  }
  const relative = shortRelativeSync(options.lastSyncedAt, options.now);
  return relative ? `Synced ${relative}` : "Synced";
}

export function calendarSyncTooltip(lastSyncedAt: string, detail: string): string {
  if (detail) return detail;
  if (!lastSyncedAt) return "Calendar has not synced yet";
  const date = parseISO(lastSyncedAt);
  if (Number.isNaN(date.getTime())) return "Calendar has not synced yet";
  return `Last synced ${format(date, "PPpp")}`;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}
