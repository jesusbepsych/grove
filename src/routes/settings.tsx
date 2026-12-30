import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, parseISO } from "date-fns";
import { RefreshCw } from "lucide-react";
import { Shell } from "@/components/grove/shell";
import { Button } from "@/components/grove/ui";
import {
  dismissCalendarMutation,
  loadSyncedCalendar,
  retryCalendarMutation,
  setSyncedCalendarSelected,
} from "@/lib/grove/calendar.functions";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import { useGrove } from "@/lib/grove/store";
import { useManualCalendarSync } from "@/lib/grove/use-manual-calendar-sync";
import { queueBotAction, setGrokBotConnected } from "@/lib/grove/routines.functions";
import { useInvalidateGrokBots } from "@/lib/grove/use-grok-bots";
import { cn } from "@/lib/cn";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

function SettingsPage() {
  const weekStartsOn = useGrove((state) => state.weekStartsOn);
  const setWeekStartsOn = useGrove((state) => state.setWeekStartsOn);
  const showSample = useGrove((state) => state.showSample);
  const setShowSample = useGrove((state) => state.setShowSample);
  const showSampleCounts = useGrove((state) => state.showSampleCounts);
  const setShowSampleCounts = useGrove((state) => state.setShowSampleCounts);
  const showSampleTimers = useGrove((state) => state.showSampleTimers);
  const setShowSampleTimers = useGrove((state) => state.setShowSampleTimers);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const setShowSampleRunning = useGrove((state) => state.setShowSampleRunning);
  const sources = useGrove((state) => state.sources);
  const toggleSource = useGrove((state) => state.toggleSource);
  const showMailroom = useGrove((state) => state.showMailroom);
  const setShowMailroom = useGrove((state) => state.setShowMailroom);

  return (
    <Shell>
      <h1 className="font-display text-4xl">Settings</h1>
      <p className="mt-1 max-w-lg text-sm text-mute">
        Jots stay on this device. Calendar days and Grok Bot routines arrive when their sync routines write them.
      </p>
      <GoogleCalendarSettings />
      <GrokBotSettings />
      <div className="mt-6 max-w-xl space-y-3">
        <Toggle
          on={weekStartsOn === 1}
          label="Week starts Monday"
          hint="Otherwise the grid opens on Sunday."
          onClick={() => setWeekStartsOn(weekStartsOn === 1 ? 0 : 1)}
        />
        <Toggle
          on={showSample}
          label="Sample calendar fallback"
          hint="Example events, with Google's colors, when live Calendar isn't available."
          onClick={() => setShowSample(!showSample)}
        />
        <Toggle
          on={showSampleCounts}
          label="Sample run counts"
          hint="Example totals on the roster. Off shows real run counts from connected Grok Bots, or runs recorded on this device."
          onClick={() => setShowSampleCounts(!showSampleCounts)}
        />
        <Toggle
          on={showSampleTimers}
          label="Sample routine timers"
          hint="Example countdowns on the roster. Off shows each bot's real next run."
          onClick={() => setShowSampleTimers(!showSampleTimers)}
        />
        <Toggle
          on={showSampleRunning}
          label="Sample running bot"
          hint="Sol, a sample companion mid-routine. Not connected to a live bot."
          onClick={() => setShowSampleRunning(!showSampleRunning)}
        />
        <Toggle on={sources.bots} label="Show bot routines" hint="Robot markers on the calendar." onClick={() => toggleSource("bots")} />
        <Toggle on={sources.events} label="Show calendar events" hint="Dots from Google, or the sample set." onClick={() => toggleSource("events")} />
        <Toggle on={sources.jots} label="Show jots" hint="Checkboxes you can tick off." onClick={() => toggleSource("jots")} />
        <Toggle
          on={showMailroom}
          label="Show Mailroom"
          hint="Three courier inboxes below the calendar. Letters arrive when the mail sync writes them."
          onClick={() => setShowMailroom(!showMailroom)}
        />
      </div>
      <section className="mt-8 max-w-xl rounded-3xl bg-paper p-5 shadow-card">
        <h2 className="font-display text-2xl">How load is counted</h2>
        <p className="mt-2 text-sm text-mute">
          The figure only watches Google events and jots, never bot routines. It looks forward from today, or from a future day you select. The next 7 days weigh the most, then each week after counts a little less, out to 28 days. Checking a jot lightens it immediately.
        </p>
      </section>
    </Shell>
  );
}

function GoogleCalendarSettings() {
  const calendarMode = useGrove((state) => state.calendarMode);
  const setCalendarMode = useGrove((state) => state.setCalendarMode);
  const remoteCalendars = useGrove((state) => state.remoteCalendars);
  const selectedCalendarIds = useGrove((state) => state.selectedCalendarIds);
  const toggleCalendarId = useGrove((state) => state.toggleCalendarId);
  const lastSyncedAt = useGrove((state) => state.lastSyncedAt);
  const failedMutations = useGrove((state) => state.failedMutations);
  const setFailedMutations = useGrove((state) => state.setFailedMutations);
  const client = useQueryClient();
  const manual = useManualCalendarSync();
  const staticSite = isStaticPagesRuntime();
  const syncing = manual.phase === "syncing";
  const query = useQuery({
    queryKey: ["gcal", "settings"],
    enabled: !staticSite && calendarMode === "live",
    queryFn: () =>
      loadSyncedCalendar({
        data: {
          timeMin: new Date(Date.now() - 86400000 * 40).toISOString(),
          timeMax: new Date(Date.now() + 86400000 * 40).toISOString(),
          selectedCalendarIds: null,
        },
      }),
    retry: 0,
    staleTime: 30_000,
  });

  const calendars = query.data?.calendars ?? remoteCalendars;
  const selected = selectedCalendarIds ?? calendars.filter((calendar) => calendar.selected).map((calendar) => calendar.id);
  const syncedAt = query.data?.lastSyncedAt ?? lastSyncedAt;
  const failed = query.data?.failed ?? failedMutations;

  return (
    <section className="mt-6 max-w-xl rounded-3xl bg-paper p-5 shadow-card" data-calendar-settings="true">
      <h2 className="font-display text-2xl">Google Calendar</h2>
      <p className="mt-2 text-sm text-mute">
        Live days come from the routine sync. Sync asks Google Calendar for fresh days now. Sample data stays on this device.
      </p>
      <div className="mt-4 flex rounded-full bg-cream p-1" role="group" aria-label="Calendar source">
        {(["live", "sample"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setCalendarMode(mode)}
            className={cn(
              "h-10 flex-1 rounded-full px-3 text-sm",
              calendarMode === mode ? "bg-teal text-paper" : "text-mute",
            )}
            aria-pressed={calendarMode === mode}
          >
            {mode === "live" ? "Live synced" : "Sample data"}
          </button>
        ))}
      </div>

      {staticSite ? (
        <p className="mt-4 text-sm text-mute" data-calendar-status="pages">
          This published copy uses sample days. The routine sync writes to the live Grove app.
        </p>
      ) : calendarMode === "sample" ? (
        <p className="mt-4 text-sm text-mute" data-calendar-status="sample">
          Sample data is on. Switch to Live synced to read the routine calendar.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm" data-calendar-status={syncing ? "syncing" : syncedAt ? "connected" : "waiting"}>
            {syncing
              ? "Syncing with Google Calendar…"
              : syncedAt
                ? "The routine calendar is loaded."
                : "Waiting for first routine sync."}
          </p>
          {syncedAt ? <p className="text-xs text-mute">Last synced {formatSynced(syncedAt)}</p> : null}
          <Button
            variant="quiet"
            disabled={syncing}
            data-manual-sync={manual.phase}
            onClick={() => {
              void manual.start();
            }}
          >
            <RefreshCw className={cn("size-3.5", syncing && "animate-spin")} aria-hidden="true" />
            {syncing ? "Syncing…" : "Sync"}
          </Button>
          {manual.detail && !syncing ? (
            <p
              className={cn("text-sm", manual.phase === "error" || manual.phase === "missing_secret" ? "text-clay" : "text-mute")}
              role="status"
              data-manual-sync-detail={manual.phase}
            >
              {manual.detail}
            </p>
          ) : null}
          {failed.length > 0 ? (
            <ul className="space-y-2" data-failed-sync="true">
              {failed.map((item) => (
                <li key={item.id} className="rounded-2xl bg-cream px-3 py-2 text-sm">
                  <p>{item.error}</p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="quiet"
                      onClick={() => {
                        void retryCalendarMutation({ data: { id: item.id } }).then(() => {
                          setFailedMutations(failedMutations.filter((row) => row.id !== item.id));
                          void client.invalidateQueries({ queryKey: ["gcal"] });
                        });
                      }}
                    >
                      Retry
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        void dismissCalendarMutation({ data: { id: item.id } }).then(() => {
                          setFailedMutations(failedMutations.filter((row) => row.id !== item.id));
                          void client.invalidateQueries({ queryKey: ["gcal"] });
                        });
                      }}
                    >
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {calendars.length > 0 ? (
            <ul className="space-y-2" data-calendar-list="true">
              {calendars.map((calendar) => {
                const on = selected.includes(calendar.id);
                return (
                  <li key={calendar.id}>
                    <label className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          toggleCalendarId(calendar.id);
                          void setSyncedCalendarSelected({ data: { calendarId: calendar.id, selected: !on } });
                        }}
                        aria-label={`Show ${calendar.summary}`}
                      />
                      <span
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: calendar.color ?? "#039be5" }}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {calendar.summary}
                        {calendar.primary ? " · Primary" : ""}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

function GrokBotSettings() {
  const staticSite = isStaticPagesRuntime();
  const snapshot = useGrove((state) => state.liveSnapshot);
  const showInternalRoutines = useGrove((state) => state.showInternalRoutines);
  const setShowInternalRoutines = useGrove((state) => state.setShowInternalRoutines);
  const refresh = useInvalidateGrokBots();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const bots = (snapshot?.bots ?? []).filter((bot) => bot.present);

  return (
    <section className="mt-6 max-w-xl rounded-3xl bg-paper p-5 shadow-card" data-grok-bot-settings="true">
      <h2 className="font-display text-2xl">Grok Bot routines</h2>
      <p className="mt-2 text-sm text-mute">
        Connected Grok Bots and their routines sync into Grove. Internal Grove sync routines stay hidden unless you turn them on.
      </p>
      {staticSite ? (
        <p className="mt-4 text-sm text-mute">This published copy uses sample bots. Live routines write to the Grove app.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm">
            {snapshot?.lastSyncedAt ? `Last synced ${formatSynced(snapshot.lastSyncedAt)}` : "Waiting for the first routines sync."}
          </p>
          <Button
            variant="quiet"
            disabled={syncing}
            onClick={() => {
              setSyncing(true);
              setError("");
              void queueBotAction({ data: { action: "sync_now", payload: {} } })
                .then(() => refresh())
                .catch(() => setError("Couldn't start a routines sync."))
                .finally(() => setSyncing(false));
            }}
          >
            <RefreshCw className={cn("size-3.5", syncing && "animate-spin")} aria-hidden="true" />
            {syncing ? "Syncing…" : "Sync routines now"}
          </Button>
          {error ? <p className="text-sm text-clay">{error}</p> : null}
          <Toggle
            on={showInternalRoutines}
            label="Show internal Grove sync routines"
            hint="Calendar sync, bot actions, and routines sync stay off the roster unless this is on."
            onClick={() => setShowInternalRoutines(!showInternalRoutines)}
          />
          {bots.length > 0 ? (
            <ul className="space-y-2">
              {bots.map((bot) => (
                <li key={bot.id}>
                  <label className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={bot.connected}
                      onChange={() => {
                        void setGrokBotConnected({ data: { botId: bot.id, connected: !bot.connected } }).then(() => refresh());
                      }}
                      aria-label={`Connect ${bot.displayName?.trim() || bot.name}`}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {bot.displayName?.trim() || bot.name}
                      {bot.internal ? " · Internal" : ""}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

function formatSynced(iso: string): string {
  const date = parseISO(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format(date, "MMM d, h:mm a");
}

function Toggle({
  on,
  label,
  hint,
  onClick,
}: {
  on: boolean;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="flex w-full items-center gap-4 rounded-3xl bg-paper p-4 text-left shadow-card"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="mt-1 block text-sm text-mute">{hint}</span>
      </span>
      <span className={cn("h-7 w-12 rounded-full p-1", on ? "bg-teal" : "bg-line")}>
        <span className={cn("block size-5 rounded-full bg-paper transition-transform", on && "translate-x-5")} />
      </span>
    </button>
  );
}
