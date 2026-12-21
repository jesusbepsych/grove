import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { useEffect } from "react";
import { Shell, continueCalendarLogin } from "@/components/grove/shell";
import { Button } from "@/components/grove/ui";
import { useRefetchWhenConnectorReady } from "@/lib/app-data/use-connector-readiness";
import { listGoogleCalendars } from "@/lib/grove/calendar.functions";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import { useGrove } from "@/lib/grove/store";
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

  return (
    <Shell>
      <h1 className="font-display text-4xl">Settings</h1>
      <p className="mt-1 max-w-lg text-sm text-mute">
        Grove keeps jots and bots on this device. Google events load when Calendar is connected through Grok.
      </p>
      <GoogleCalendarSettings />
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
          hint="Example totals on the roster. Off shows only runs recorded on this device."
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
  const remote = useGrove((state) => state.remote);
  const remoteMessage = useGrove((state) => state.remoteMessage);
  const remoteErrorKind = useGrove((state) => state.remoteErrorKind);
  const remoteCalendars = useGrove((state) => state.remoteCalendars);
  const selectedCalendarIds = useGrove((state) => state.selectedCalendarIds);
  const toggleCalendarId = useGrove((state) => state.toggleCalendarId);
  const lastSyncedAt = useGrove((state) => state.lastSyncedAt);
  const setRemoteCalendars = useGrove((state) => state.setRemoteCalendars);
  const client = useQueryClient();
  const staticSite = isStaticPagesRuntime();
  const query = useQuery({
    queryKey: ["gcal-calendars"],
    enabled: !staticSite && calendarMode === "live",
    queryFn: () =>
      Promise.race([
        listGoogleCalendars(),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("Google Calendar sync timed out.")), 15_000);
        }),
      ]),
    retry: 0,
    staleTime: 60_000,
  });
  const pending = query.data?.pending === true || remote === "pending";
  const waitStatus = useRefetchWhenConnectorReady(pending, () => {
    void query.refetch();
  });

  const calendars = query.data?.ok ? query.data.calendars : remoteCalendars;
  useEffect(() => {
    if (query.data?.ok) setRemoteCalendars(query.data.calendars);
  }, [query.data, setRemoteCalendars]);

  const connected = remote === "google" || query.data?.ok === true;
  const selected = selectedCalendarIds ?? calendars.filter((calendar) => calendar.selected).map((calendar) => calendar.id);
  const listError = query.data && !query.data.ok ? query.data : null;
  const errorKind = listError?.errorKind ?? remoteErrorKind;
  const errorMessage = listError?.errorMessage ?? remoteMessage;

  return (
    <section className="mt-6 max-w-xl rounded-3xl bg-paper p-5 shadow-card" data-calendar-settings="true">
      <h2 className="font-display text-2xl">Google Calendar</h2>
      <p className="mt-2 text-sm text-mute">
        Live days come through Grok's calendar connection. Sample data stays on this device.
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
            {mode === "live" ? "Live Google Calendar" : "Sample data"}
          </button>
        ))}
      </div>

      {staticSite ? (
        <p className="mt-4 text-sm text-mute" data-calendar-status="pages">
          This published copy uses sample days. Open Grove from Grok to sync a live calendar.
        </p>
      ) : calendarMode === "sample" ? (
        <p className="mt-4 text-sm text-mute" data-calendar-status="sample">
          Sample data is on. Switch to Live Google Calendar to read the connected account.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm" data-calendar-status={connected ? "connected" : errorKind || remote}>
            {connected
              ? "Connected. Grove is reading the calendars you leave checked."
              : statusCopy(errorKind, errorMessage, waitStatus)}
          </p>
          {connected && lastSyncedAt ? (
            <p className="text-xs text-mute">Last synced {formatSynced(lastSyncedAt)}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="quiet"
              onClick={() => {
                void query.refetch();
                void client.invalidateQueries({ queryKey: ["gcal"] });
              }}
            >
              Sync now
            </Button>
            {errorKind === "login" || remote === "login" ? (
              <Button onClick={continueCalendarLogin}>Continue with Grok</Button>
            ) : null}
          </div>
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
                        onChange={() => toggleCalendarId(calendar.id)}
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

function statusCopy(kind: string, message: string, waitStatus: string): string {
  if (waitStatus === "not_embedded") return "Open this app from Grok to load your data.";
  if (waitStatus === "timed_out") return "Calendar is taking longer than usual. Try Sync now.";
  if (kind === "pending" || waitStatus === "waiting") return "Connecting to your data…";
  if (kind === "not_connected") return "Connect this connector in Grok to load your data.";
  if (kind === "login") return "Continue with Grok to load your data.";
  if (kind === "scope_denied") return "This view isn't available — the app requested a tool outside its grant.";
  if (kind === "access_denied") return "You don't have access to this data.";
  return message || "Google Calendar isn't connected yet. Sample days stay on until it is.";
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
