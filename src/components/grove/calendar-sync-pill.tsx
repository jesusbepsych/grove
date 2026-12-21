import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { useGrove } from "@/lib/grove/store";

export function CalendarSyncPill() {
  const remote = useGrove((state) => state.remote);
  const calendarMode = useGrove((state) => state.calendarMode);
  const lastSyncedAt = useGrove((state) => state.lastSyncedAt);
  const client = useQueryClient();
  const live = calendarMode === "live" && remote === "google";
  const loading = calendarMode === "live" && (remote === "idle" || remote === "pending");
  const failed = calendarMode === "live" && (remote === "error" || remote === "login");

  if (calendarMode === "sample") {
    return (
      <span className="hidden h-9 items-center rounded-full bg-cream px-3 text-xs text-mute sm:inline-flex" data-sync-pill="sample">
        Sample data
      </span>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex h-9 items-center gap-1 rounded-full px-2 text-xs",
        live ? "bg-mist text-teal-deep" : "bg-cream text-mute",
      )}
      data-sync-pill={live ? "live" : failed ? "error" : "pending"}
    >
      <span className="hidden max-w-28 truncate px-1 sm:inline">
        {live ? "Google" : loading ? "Syncing" : failed ? "Sync failed" : "Sample"}
      </span>
      <button
        type="button"
        className="inline-flex size-8 items-center justify-center rounded-full hover:bg-paper"
        aria-label="Sync Google Calendar now"
        onClick={() => {
          void client.invalidateQueries({ queryKey: ["gcal"] });
          void client.invalidateQueries({ queryKey: ["gcal-calendars"] });
        }}
      >
        <RefreshCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden="true" />
      </button>
      {live && lastSyncedAt ? <span className="sr-only">Last synced {lastSyncedAt}</span> : null}
    </div>
  );
}
