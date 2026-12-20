import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/grove/shell";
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
      <div className="mt-6 max-w-xl space-y-3">
        <Toggle
          on={weekStartsOn === 1}
          label="Week starts Monday"
          hint="Otherwise the grid opens on Sunday."
          onClick={() => setWeekStartsOn(weekStartsOn === 1 ? 0 : 1)}
        />
        <Toggle
          on={showSample}
          label="Sample calendar"
          hint="Example events, with Google's colors, when Calendar isn't connected."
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
