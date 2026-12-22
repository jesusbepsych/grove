import { useNavigate } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { useMemo, useState } from "react";
import { withSampleBots } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import { eventsFor } from "./shell";
import { useNow } from "./clock";
import { fieldClass, useEscape } from "./ui";

export function SearchDialog() {
  const open = useGrove((state) => state.searchOpen);
  const setSearchOpen = useGrove((state) => state.setSearchOpen);
  const jots = useGrove((state) => state.jots);
  const storedBots = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const botsSource = useGrove((state) => state.botsSource);
  const remote = useGrove((state) => state.remote);
  const remoteEvents = useGrove((state) => state.remoteEvents);
  const showSample = useGrove((state) => state.showSample);
  const calendarMode = useGrove((state) => state.calendarMode);
  const setSelected = useGrove((state) => state.setSelected);
  const setCursor = useGrove((state) => state.setCursor);
  const setOpenBot = useGrove((state) => state.setOpenBot);
  const now = useNow();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  useEscape(open, () => setSearchOpen(false));

  const needle = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!needle || !now) return { jots: [], routines: [], events: [] };
    const bots = withSampleBots(storedBots, showSampleRunning && botsSource !== "live", now);
    const events = eventsFor(now, remote, remoteEvents, showSample, calendarMode);
    return {
      jots: jots.filter((jot) => jot.title.toLowerCase().includes(needle)).slice(0, 6),
      routines: bots
        .filter((bot) => !bot.discontinued)
        .flatMap((bot) =>
          bot.routines
            .filter(
              (routine) =>
                routine.title.toLowerCase().includes(needle) ||
                bot.name.toLowerCase().includes(needle),
            )
            .map((routine) => ({ bot, routine })),
        )
        .slice(0, 6),
      events: events.filter((event) => event.title.toLowerCase().includes(needle)).slice(0, 6),
    };
  }, [needle, now, jots, storedBots, showSampleRunning, botsSource, remote, remoteEvents, showSample, calendarMode]);

  if (!open) return null;

  const goToDay = (date: string, botId?: string) => {
    setSelected(date);
    setCursor(date);
    if (botId) setOpenBot(botId);
    setSearchOpen(false);
    setQuery("");
    void navigate({ to: "/" });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 px-4 pt-16 md:pt-24" onClick={() => setSearchOpen(false)}>
      <div
        className="w-full max-w-lg rounded-3xl bg-paper p-4 shadow-card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label="Search"
      >
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search events, jots, routines"
          className={fieldClass}
        />
        <div className="mt-3 max-h-80 space-y-4 overflow-y-auto">
          <ResultGroup title="Jots">
            {results.jots.map((jot) => (
              <button key={jot.id} type="button" className="block w-full rounded-xl px-3 py-2 text-left hover:bg-mist" onClick={() => goToDay(jot.date)}>
                <span className="block text-sm">{jot.title}</span>
                <span className="text-xs text-mute">{format(parseISO(jot.date), "MMM d")}</span>
              </button>
            ))}
          </ResultGroup>
          <ResultGroup title="Routines">
            {results.routines.map(({ bot, routine }) => (
              <button
                key={routine.id}
                type="button"
                className="block w-full rounded-xl px-3 py-2 text-left hover:bg-mist"
                onClick={() => goToDay(now ? format(now, "yyyy-MM-dd") : bot.createdAt.slice(0, 10), bot.id)}
              >
                <span className="block text-sm">{routine.title}</span>
                <span className="text-xs text-mute">{bot.name}</span>
              </button>
            ))}
          </ResultGroup>
          <ResultGroup title="Calendar">
            {results.events.map((event) => (
              <button
                key={event.id}
                type="button"
                className="block w-full rounded-xl px-3 py-2 text-left hover:bg-mist"
                onClick={() => goToDay(event.allDay ? event.start.slice(0, 10) : format(parseISO(event.start), "yyyy-MM-dd"))}
              >
                <span className="block text-sm">{event.title}</span>
                <span className="text-xs text-mute">{event.sample ? "Sample" : "Google"}</span>
              </button>
            ))}
          </ResultGroup>
          {needle && !results.jots.length && !results.routines.length && !results.events.length ? (
            <p className="px-3 text-sm text-mute">Nothing matches that.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const list = Array.isArray(children) ? children : [children];
  const filled = list.some(Boolean);
  if (!filled) return null;
  return (
    <div>
      <p className="px-3 text-xs font-medium tracking-wide text-mute uppercase">{title}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
