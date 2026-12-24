import { useNavigate } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { Search, X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { calendarSearchHasHits, searchCalendarItems } from "@/lib/grove/calendar-search";
import { useGrove } from "@/lib/grove/store";
import { eventsFor } from "./shell";

export function CalendarSearch({
  now,
  inputRef,
}: {
  now: Date;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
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
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const needle = query.trim();

  const events = eventsFor(now, remote, remoteEvents, showSample, calendarMode);
  const results = useMemo(
    () =>
      searchCalendarItems({
        query,
        now,
        jots,
        bots: storedBots,
        events,
        showSampleRunning,
        botsSource,
      }),
    [query, now, jots, storedBots, events, showSampleRunning, botsSource],
  );

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const clearSearch = () => {
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  };

  const goToDay = (date: string, botId?: string) => {
    setSelected(date);
    setCursor(date);
    if (botId) setOpenBot(botId);
    setQuery("");
    setOpen(false);
    void navigate({ to: "/" });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (query) {
      setQuery("");
      setOpen(false);
      return;
    }
    setOpen(false);
    inputRef.current?.blur();
  };

  const showResults = open && needle.length > 0;

  return (
    <div className="cal-search" ref={rootRef}>
      <Search className="cal-icon cal-search-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="cal-search-input"
        value={query}
        placeholder="Search"
        aria-label="Search events"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={showResults}
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim()) setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {query ? (
        <button
          type="button"
          className="cal-search-clear"
          aria-label="Clear search"
          onClick={clearSearch}
        >
          <X className="cal-icon" aria-hidden="true" />
        </button>
      ) : null}
      {showResults ? (
        <div className="cal-search-results" id={listId} role="listbox" aria-label="Search results">
          <ResultGroup title="Jots">
            {results.jots.map((jot) => (
              <button
                key={jot.id}
                type="button"
                role="option"
                className="cal-search-hit"
                onClick={() => goToDay(jot.date)}
              >
                <span className="cal-search-hit-title">{jot.title}</span>
                <span className="cal-search-hit-meta">{format(parseISO(jot.date), "MMM d")}</span>
              </button>
            ))}
          </ResultGroup>
          <ResultGroup title="Routines">
            {results.routines.map(({ bot, routine }) => (
              <button
                key={routine.id}
                type="button"
                role="option"
                className="cal-search-hit"
                onClick={() => goToDay(format(now, "yyyy-MM-dd"), bot.id)}
              >
                <span className="cal-search-hit-title">{routine.title}</span>
                <span className="cal-search-hit-meta">{bot.name}</span>
              </button>
            ))}
          </ResultGroup>
          <ResultGroup title="Calendar">
            {results.events.map((event) => (
              <button
                key={event.id}
                type="button"
                role="option"
                className="cal-search-hit"
                onClick={() =>
                  goToDay(
                    event.allDay
                      ? event.start.slice(0, 10)
                      : format(parseISO(event.start), "yyyy-MM-dd"),
                  )
                }
              >
                <span className="cal-search-hit-title">{event.title}</span>
                <span className="cal-search-hit-meta">{event.sample ? "Sample" : "Google"}</span>
              </button>
            ))}
          </ResultGroup>
          {calendarSearchHasHits(results) ? null : (
            <p className="cal-search-empty">Nothing matches that.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const list = Array.isArray(children) ? children : [children];
  const filled = list.some(Boolean);
  if (!filled) return null;
  return (
    <div className="cal-search-group">
      <p className="cal-search-group-title">{title}</p>
      <div>{children}</div>
    </div>
  );
}
