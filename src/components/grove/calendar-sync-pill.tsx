import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { useGrove } from "@/lib/grove/store";
import { useManualCalendarSync } from "@/lib/grove/use-manual-calendar-sync";

export function CalendarSyncPill() {
  const remote = useGrove((state) => state.remote);
  const calendarMode = useGrove((state) => state.calendarMode);
  const lastSyncedAt = useGrove((state) => state.lastSyncedAt);
  const pendingSyncCount = useGrove((state) => state.pendingSyncCount);
  const manual = useManualCalendarSync();
  const live = calendarMode === "live" && remote === "google";
  const waiting = calendarMode === "live" && !lastSyncedAt && remote !== "error";
  const syncing = manual.phase === "syncing";

  if (calendarMode === "sample") {
    return (
      <span className="hidden h-9 items-center rounded-full bg-cream px-3 text-xs text-mute sm:inline-flex" data-sync-pill="sample">
        Sample data
      </span>
    );
  }

  const label =
    manual.phase === "idle"
      ? live
        ? syncedLabel(lastSyncedAt)
        : remote === "error"
          ? "Sync failed"
          : waiting
            ? "Waiting for first sync"
            : "Syncing"
      : manual.label;

  return (
    <div
      className={cn(
        "inline-flex h-9 items-center gap-1 rounded-full px-2 text-xs",
        live ? "bg-mist text-teal-deep" : "bg-cream text-mute",
      )}
      data-sync-pill={live ? "live" : remote === "error" ? "error" : "pending"}
      data-manual-sync={manual.phase}
      title={manual.detail || undefined}
    >
      <span className={cn("max-w-40 truncate px-1", manual.phase === "idle" && "hidden sm:inline")} aria-live="polite">
        {label}
      </span>
      {pendingSyncCount > 0 ? (
        <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] text-clay" data-pending-sync="true">
          Pending sync
        </span>
      ) : null}
      <button
        type="button"
        className="inline-flex size-8 items-center justify-center rounded-full hover:bg-paper disabled:opacity-60"
        aria-label={syncing ? "Syncing calendar" : "Sync calendar"}
        aria-busy={syncing}
        disabled={syncing}
        onClick={() => {
          void manual.start();
        }}
      >
        <RefreshCw className={cn("size-3.5", (syncing || remote === "pending") && "animate-spin")} aria-hidden="true" />
      </button>
    </div>
  );
}

function syncedLabel(iso: string): string {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return "Synced";
  return `Synced ${formatDistanceToNowStrict(date, { addSuffix: true })}`;
}
