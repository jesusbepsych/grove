import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  dayKey,
  dayLetters,
  eventColor,
  eventMinutes,
  eventOnDay,
  formatEventTime,
  jotDoneOn,
  jotOccursOn,
  jotSwatch,
  statusFor,
  weekdayNames,
  withSampleBots,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot, GEvent, Jot } from "@/lib/grove/types";
import {
  BOT_SPINE_COLOR,
  layoutWeekSources,
  type SourceSpan,
} from "@/lib/grove/composite";
import {
  BASE_HOUR_PX,
  BLOCK_GAP_PX,
  BLOCK_PAD_Y_PX,
  LINE_PX,
  blockHeightFor,
  compositeContentHeight,
  hourOffset,
  hourRowHeights,
  minutesToOffset,
  titleLineBudget,
  totalHourHeight,
} from "@/lib/grove/hours";
import {
  SHORT_EVENT_PX,
  columnMetrics,
  eventBlockHeight,
  isShortEvent,
  layoutDayEvents,
} from "@/lib/grove/overlap";
import { defaultRailOpen } from "@/lib/grove/rail";
import { ActivityFeed } from "./activity-feed";
import { CompositeStack } from "./composite-block";
import { ConnectDialog } from "./connect-dialog";
import { EventOverflowChip } from "./event-overflow";
import { Robot } from "./robot";
import { continueCalendarLogin, eventsFor } from "./shell";
import { Button, fieldClass } from "./ui";

export function CalendarBoard({ now }: { now: Date }) {
  const view = useGrove((state) => state.view);
  const setView = useGrove((state) => state.setView);
  const weekStartsOn = useGrove((state) => state.weekStartsOn);
  const sources = useGrove((state) => state.sources);
  const toggleSource = useGrove((state) => state.toggleSource);
  const cursor = useGrove((state) => state.cursor);
  const selected = useGrove((state) => state.selected);
  const setCursor = useGrove((state) => state.setCursor);
  const setSelected = useGrove((state) => state.setSelected);
  const jots = useGrove((state) => state.jots);
  const bots = useGrove((state) => state.bots);
  const remote = useGrove((state) => state.remote);
  const remoteEvents = useGrove((state) => state.remoteEvents);
  const remoteMessage = useGrove((state) => state.remoteMessage);
  const showSample = useGrove((state) => state.showSample);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const railOpen = useGrove((state) => state.railOpen);
  const setRailOpen = useGrove((state) => state.setRailOpen);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = dayKey(now);
  const railTouched = useRef(false);

  useEffect(() => {
    if (!useGrove.getState().selected) {
      setSelected(today);
      setCursor(today);
    }
  }, [today, setSelected, setCursor]);

  useEffect(() => {
    const syncRail = () => {
      if (!railTouched.current) setRailOpen(defaultRailOpen(window.innerWidth));
    };
    syncRail();
    const unsub = useGrove.persist.onFinishHydration(syncRail);
    window.addEventListener("resize", syncRail);
    return () => {
      unsub();
      window.removeEventListener("resize", syncRail);
    };
  }, [setRailOpen]);

  const focus = cursor ? parseISO(cursor) : now;
  const selectedDate = selected ? parseISO(selected) : now;
  const events = eventsFor(now, remote, remoteEvents, showSample);
  const activeBots = withSampleBots(bots, showSampleRunning, now).filter((bot) => !bot.discontinued);

  useEffect(() => {
    if (!filtersOpen) return;
    document.getElementById("calendar-filters")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [filtersOpen]);

  const shift = (dir: -1 | 1) => {
    const next = view === "week"
      ? (dir < 0 ? subWeeks(focus, 1) : addWeeks(focus, 1))
      : (dir < 0 ? subMonths(focus, 1) : addMonths(focus, 1));
    setCursor(dayKey(next));
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <div className="grove-board grid h-full min-h-0 min-w-0 gap-3" data-rail={railOpen ? "open" : "closed"}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
        <Roster now={now} bots={activeBots} />
        <JotComposer selected={selected || today} />
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-paper p-3 shadow-card sm:p-4">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl sm:text-3xl">
              {view === "week" ? `Week of ${format(startOfWeek(focus, { weekStartsOn }), "MMM d")}` : format(focus, "MMMM yyyy")}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-mist"
                onClick={() => useGrove.getState().setSearchOpen(true)}
                aria-label="Search"
              >
                <Search className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="h-11 rounded-full px-3 text-sm text-teal-deep transition-colors hover:bg-mist"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((open) => !open)}
              >
                Filters
              </button>
              <button
                type="button"
                className="h-11 rounded-full px-3 text-sm text-teal-deep transition-colors hover:bg-mist"
                aria-pressed={railOpen}
                aria-controls="day-rail"
                onClick={() => {
                  railTouched.current = true;
                  setRailOpen(!railOpen);
                }}
              >
                {railOpen ? "Hide day" : "Day"}
              </button>
              <Button variant="quiet" className="size-11 px-0" onClick={() => shift(-1)} aria-label="Previous">
                ‹
              </Button>
              <Button variant="quiet" className="h-11" onClick={() => { setCursor(today); setSelected(today); }}>
                Today
              </Button>
              <Button variant="quiet" className="size-11 px-0" onClick={() => shift(1)} aria-label="Next">
                ›
              </Button>
            </div>
          </div>
          <div
            id="calendar-filters"
            className="fold relative z-20 shrink-0 scroll-mb-32"
            data-open={filtersOpen ? "true" : "false"}
            inert={filtersOpen ? undefined : true}
          >
            <div className="fold-inner">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <SourceToggle on={sources.bots} onClick={() => toggleSource("bots")} label="Bots" />
                <SourceToggle on={sources.events} onClick={() => toggleSource("events")} label="Calendar" />
                <SourceToggle on={sources.jots} onClick={() => toggleSource("jots")} label="Jots" />
                <div className="flex rounded-full bg-cream p-1" role="group" aria-label="Calendar view">
                  {(["week", "month"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setView(mode)}
                      className={cn(
                        "h-9 rounded-full px-3 text-sm capitalize",
                        view === mode ? "bg-teal text-paper" : "text-mute",
                      )}
                      aria-pressed={view === mode}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-mute">
                  {remote === "google" ? "Google Calendar" : showSample ? "Sample calendar" : "Calendar hidden"}
                </span>
              </div>
            </div>
          </div>
          {remote !== "google" && remote !== "idle" ? (
            <p className="mb-3 text-sm text-mute">
              {remoteMessage || "Google Calendar isn't available yet."}{" "}
              {remote === "login" ? (
                <button type="button" className="text-teal-deep underline" onClick={continueCalendarLogin}>
                  Continue with Grok
                </button>
              ) : null}
            </p>
          ) : null}
          <div className="min-h-0 flex-1 overflow-auto pb-3" data-calendar-scroll="true">
          {view === "week" ? (
            <WeekGrid
              now={now}
              focus={focus}
              weekStartsOn={weekStartsOn}
              selected={selected || today}
              bots={sources.bots ? activeBots : []}
              events={sources.events ? events : []}
              jots={sources.jots ? jots : []}
            />
          ) : (
            <MonthGrid
              now={now}
              focus={focus}
              weekStartsOn={weekStartsOn}
              selected={selected || today}
              bots={sources.bots ? activeBots : []}
              events={sources.events ? events : []}
              jots={sources.jots ? jots : []}
            />
          )}
          </div>
        </section>
      </div>
      {railOpen ? (
        <aside id="day-rail" className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden" data-day-rail="true">
          <DayDetail
            now={now}
            date={selectedDate}
            bots={sources.bots ? activeBots : []}
            events={sources.events ? events : []}
            jots={sources.jots ? jots : []}
            onHide={() => {
              railTouched.current = true;
              setRailOpen(false);
            }}
          />
          <div className="flex min-h-[120px] min-w-0 flex-1 flex-col overflow-hidden">
            <ActivityFeed />
          </div>
        </aside>
      ) : null}
      </div>
    </div>
  );
}

function Roster({ now, bots }: { now: Date; bots: Bot[] }) {
  const setOpenBot = useGrove((state) => state.setOpenBot);
  const [connect, setConnect] = useState(false);
  return (
    <>
      <div className="flex shrink-0 gap-2 overflow-x-auto pb-1">
        {bots.map((bot) => (
          <button
            key={bot.id}
            type="button"
            onClick={() => setOpenBot(bot.id)}
            className="flex w-24 shrink-0 flex-col items-center rounded-2xl bg-paper px-2 py-2 shadow-card"
          >
            <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-12" />
            <span className="mt-1 max-w-full truncate text-sm">{bot.name}</span>
            {bot.placeholder ? <span className="text-[11px] leading-tight text-clay">Placeholder</span> : null}
            {bot.sample ? <span className="text-[11px] leading-tight text-clay">Sample</span> : null}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setConnect(true)}
          className="flex h-auto w-24 shrink-0 flex-col items-center justify-center rounded-2xl border border-dashed border-line text-sm text-mute"
        >
          Connect
        </button>
      </div>
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </>
  );
}

function JotComposer({ selected }: { selected: string }) {
  const addJot = useGrove((state) => state.addJot);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(selected);
  const [repeat, setRepeat] = useState<"none" | "daily" | "weekly" | "monthly">("none");

  useEffect(() => {
    setDate(selected);
  }, [selected]);

  return (
    <form
      className="flex shrink-0 flex-col gap-2 rounded-3xl bg-paper p-3 shadow-card sm:flex-row sm:items-center"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        addJot(title, date, repeat);
        setTitle("");
      }}
    >
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Jot a task"
        aria-label="Jot a task"
        className={cn(fieldClass, "sm:flex-1")}
      />
      <input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Jot date" className={cn(fieldClass, "sm:w-40")} />
      <select
        value={repeat}
        onChange={(event) => setRepeat(event.target.value as typeof repeat)}
        aria-label="Repeat"
        className={cn(fieldClass, "sm:w-32")}
      >
        <option value="none">Once</option>
        <option value="daily">Daily</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
      </select>
      <Button type="submit" disabled={!title.trim()}>
        Add
      </Button>
    </form>
  );
}

function SourceToggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("h-9 rounded-full px-3 text-sm", on ? "bg-teal text-paper" : "bg-paper text-mute shadow-card")}
    >
      {label}
    </button>
  );
}

function markersFor(date: Date, bots: Bot[], events: GEvent[], jots: Jot[]) {
  const key = dayKey(date);
  const dow = date.getDay();
  const botHits = bots.filter((bot) =>
    bot.routines.some((routine) => routine.enabled && !routine.paused && routine.days.includes(dow)),
  );
  const dayEvents = events.filter((event) => eventOnDay(event, key)).sort((a, b) => eventMinutes(a) - eventMinutes(b));
  const dayJots = jots.filter((jot) => jotOccursOn(jot, date));
  return { key, botHits, dayEvents, dayJots };
}

function MonthGrid(props: GridProps) {
  const start = startOfWeek(startOfMonth(props.focus), { weekStartsOn: props.weekStartsOn });
  const end = endOfWeek(endOfMonth(props.focus), { weekStartsOn: props.weekStartsOn });
  const days: Date[] = [];
  for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) days.push(cursor);
  const letters = dayLetters(props.weekStartsOn);
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-mute">
        {letters.map((letter, index) => (
          <div key={`${letter}-${index}`} className="py-1">{letter}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date) => (
          <DayCell key={dayKey(date)} date={date} muted={!isSameMonth(date, props.focus)} {...props} />
        ))}
      </div>
    </div>
  );
}

function WeekGrid(props: GridProps) {
  const start = startOfWeek(props.focus, { weekStartsOn: props.weekStartsOn });
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const names = weekdayNames(props.weekStartsOn);
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, index) => START_HOUR + index);
  const nowMinutes = props.now.getHours() * 60 + props.now.getMinutes();
  const nowVisible = nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;
  return (
    <div className="min-h-0 overflow-x-auto">
      <div className="w-full">
        <div className="grid grid-cols-[3.25rem_repeat(7,minmax(5.5rem,1fr))] border-b border-line/70">
          <div />
          {days.map((date, index) => {
            const key = dayKey(date);
            const today = key === dayKey(props.now);
            const selected = key === props.selected;
            return (
              <button
                key={key}
                type="button"
                onClick={() => useGrove.getState().setSelected(key)}
                className={cn("border-l border-line/50 px-1 py-2 text-center", selected && "bg-[#e4f3ef] shadow-[inset_3px_0_0_#0e7c72]")}
              >
                <span className="block text-[11px] text-mute">{names[index]}</span>
                <span className={cn("mx-auto mt-1 flex size-8 items-center justify-center rounded-full text-sm tabular-nums", today && "bg-teal text-paper")}>
                  {format(date, "d")}
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid h-8 grid-cols-[3.25rem_repeat(7,minmax(5.5rem,1fr))] overflow-hidden border-b border-line/70" data-all-day-row="true">
          <div className="px-1 py-1 text-[11px] leading-6 text-mute">all day</div>
          {days.map((date) => {
            const key = dayKey(date);
            const jots = props.jots.filter((jot) => jotOccursOn(jot, date));
            const allDay = props.events.filter((event) => event.allDay && eventOnDay(event, key));
            return (
              <div
                key={key}
                onClick={() => useGrove.getState().setSelected(key)}
                className={cn("flex h-8 min-w-0 items-center gap-1 overflow-hidden border-l border-line/50 px-1", key === props.selected && "bg-[#e4f3ef] shadow-[inset_3px_0_0_#0e7c72]")}
              >
                {allDay.map((event) => (
                  <AllDayEventChip key={event.id} title={event.title} color={eventColor(event)} />
                ))}
                {jots.map((jot) => (
                  <AllDayJotChip key={jot.id} jot={jot} date={key} color={jotSwatch(props.jots, jot, date)} />
                ))}
              </div>
            );
          })}
        </div>
        <WeekHours
          days={days}
          hours={hours}
          now={props.now}
          selected={props.selected}
          nowVisible={nowVisible}
          nowMinutes={nowMinutes}
          bots={props.bots}
          events={props.events}
        />
      </div>
    </div>
  );
}

function WeekHours({
  days,
  hours,
  now,
  selected,
  nowVisible,
  nowMinutes,
  bots,
  events,
}: {
  days: Date[];
  hours: number[];
  now: Date;
  selected: string;
  nowVisible: boolean;
  nowMinutes: number;
  bots: Bot[];
  events: GEvent[];
}) {
  const models = days.map((date) => {
    const fills = eventSpans(date, { now, focus: date, weekStartsOn: 0, selected, bots, events, jots: [] });
    const routines = routineBlocks(date, { now, focus: date, weekStartsOn: 0, selected, bots, events, jots: [] });
    const sources = [...fills.map(googleSource), ...routines.map(botSource)];
    return { date, fills, layout: layoutWeekSources(sources) };
  });
  const heights = hourRowHeights(
    START_HOUR,
    END_HOUR,
    models.flatMap(({ fills, layout }) => [
      ...layout.stacks.map((stack) => ({
        start: stack.start,
        end: stack.end,
        contentHeight: compositeContentHeight(stack.lines.length > 2 ? 2 : stack.lines.length, Math.max(0, stack.lines.length - 2)),
      })),
      ...layout.googleOnly.map((item) => {
        const fill = fills.find((entry) => entry.id === item.id);
        return {
          start: item.start,
          end: item.end,
          contentHeight: fill && isShortEvent(fill.start, fill.end, fill.duration) ? SHORT_EVENT_PX : BLOCK_PAD_Y_PX * 2 + LINE_PX * 2,
        };
      }),
    ]),
    BASE_HOUR_PX,
  );
  const nowTop = minutesToOffset(nowMinutes, START_HOUR, heights);

  return (
    <div className="relative grid grid-cols-[3.25rem_repeat(7,minmax(5.5rem,1fr))]" style={{ height: totalHourHeight(heights) }}>
      <div className="relative">
        {hours.map((hour, index) => (
          <span
            key={hour}
            className="absolute right-1 -translate-y-1/2 text-[11px] text-mute"
            style={{ top: hourOffset(index, heights) }}
          >
            {hour === START_HOUR ? "" : hourLabel(hour)}
          </span>
        ))}
      </div>
      {models.map(({ date, fills, layout }) => {
        const key = dayKey(date);
        return (
          <DayColumn
            key={key}
            day={key}
            selected={key === selected}
            hours={hours}
            heights={heights}
            fills={fills.filter((fill) => layout.googleOnly.some((item) => item.id === fill.id))}
            stacks={layout.stacks}
            now={now}
            bots={bots}
            today={key === dayKey(now)}
          />
        );
      })}
      {nowVisible && days.some((date) => dayKey(date) === dayKey(now)) ? (
        <div className="pointer-events-none absolute right-0 left-[3.25rem] z-10 h-px bg-clay" style={{ top: nowTop }}>
          <span className="absolute -top-1 -left-1 size-2 rounded-full bg-clay" />
        </div>
      ) : null}
    </div>
  );
}

function DayColumn({
  day,
  selected,
  hours,
  heights,
  fills,
  stacks,
  now,
  bots,
  today,
}: {
  day: string;
  selected: boolean;
  hours: number[];
  heights: number[];
  fills: EventFill[];
  stacks: ReturnType<typeof layoutWeekSources>["stacks"];
  now: Date;
  bots: Bot[];
  today: boolean;
}) {
  const columnRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = columnRef.current;
    if (!node) return;
    const update = () => setWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const layout = width > 0 ? layoutDayEvents(fills, width) : { placed: [], overflow: [], fitColumns: 4 };
  const nextStartById = nextStartInColumn(layout.placed);

  return (
    <div
      ref={columnRef}
      onClick={() => useGrove.getState().setSelected(day)}
      className={cn("relative border-l border-line/50", selected && "bg-[#e4f3ef] shadow-[inset_3px_0_0_#0e7c72]")}
    >
      {hours.map((hour, index) => (
        <div
          key={hour}
          data-hour-row={hour}
          className="border-t border-line/50"
          style={{ height: heights[index] ?? BASE_HOUR_PX }}
        />
      ))}
      {layout.placed.map(({ item, col, cols }) => {
        const top = minutesToOffset(item.start, START_HOUR, heights);
        const short = isShortEvent(item.start, item.end, item.duration);
        const spanPx = minutesToOffset(Math.max(item.end, item.start), START_HOUR, heights) - top - BLOCK_GAP_PX;
        const rawHeight = eventBlockHeight(item.start, item.end, item.duration, spanPx);
        const nextStart = nextStartById.get(item.id);
        const room =
          nextStart === undefined
            ? rawHeight + 8
            : minutesToOffset(nextStart, START_HOUR, heights) - top - BLOCK_GAP_PX;
        const contentHeight = short ? SHORT_EVENT_PX : BLOCK_PAD_Y_PX * 2 + LINE_PX * 2;
        const height = Math.max(
          SHORT_EVENT_PX,
          short ? SHORT_EVENT_PX : Math.min(blockHeightFor(rawHeight, contentHeight), Math.max(SHORT_EVENT_PX, room)),
        );
        const wrapTitle = !short && titleLineBudget(height) === 2;
        const box = columnMetrics(col, cols, width);
        const ink = inkOn(item.color);
        return (
          <button
            key={item.id}
            type="button"
            data-week-event={item.id}
            data-short-event={short ? "true" : undefined}
            onClick={(event) => {
              event.stopPropagation();
              useGrove.getState().setSelected(day);
            }}
            className={cn(
              "week-event absolute z-0 overflow-hidden rounded-md text-left",
              short ? "flex h-[18px] items-center gap-1 bg-transparent px-0.5" : "px-1",
            )}
            style={{
              top,
              height,
              minHeight: SHORT_EVENT_PX,
              left: box.left,
              width: box.width,
              paddingTop: short ? 0 : BLOCK_PAD_Y_PX,
              paddingBottom: short ? 0 : BLOCK_PAD_Y_PX,
              backgroundColor: short ? "transparent" : item.color,
              color: short ? "var(--color-ink)" : ink,
            }}
            title={`${item.title} · ${minutesLabel(item.start)}–${minutesLabel(item.end)}`}
          >
            {short ? (
              <>
                <span
                  className="size-[18px] shrink-0 rounded-sm"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="week-title-line min-w-0 text-[11px] font-medium leading-[18px]">{item.title}</span>
              </>
            ) : (
              <span className={cn("text-[11px] font-medium", wrapTitle ? "week-title-wrap" : "week-title-line")}>{item.title}</span>
            )}
          </button>
        );
      })}
      {layout.overflow.map((slot) => {
        const top = minutesToOffset(slot.start, START_HOUR, heights);
        const height = Math.max(SHORT_EVENT_PX, minutesToOffset(slot.end, START_HOUR, heights) - top - 1);
        const box = columnMetrics(slot.col, slot.cols, width);
        return (
          <EventOverflowChip
            key={slot.id}
            count={slot.events.length}
            events={slot.events.map((item) => ({
              id: item.id,
              title: item.title,
              startLabel: minutesLabel(item.start),
              endLabel: minutesLabel(item.end),
              color: item.color,
              ink: inkOn(item.color),
            }))}
            style={
              slot.cols === 1
                ? { top: top + Math.max(0, height - 20), height: 18, left: 1, right: 1, width: "auto" }
                : { top, height: Math.min(height, 28), left: box.left, width: box.width }
            }
          />
        );
      })}
      {stacks.map((block) => {
        const top = minutesToOffset(block.start, START_HOUR, heights);
        const timeHeight = Math.max(SHORT_EVENT_PX, minutesToOffset(block.end, START_HOUR, heights) - top - BLOCK_GAP_PX);
        const contentHeight = compositeContentHeight(
          Math.min(2, block.lines.length),
          Math.max(0, block.lines.length - 2),
        );
        return (
          <CompositeStack
            key={block.id}
            block={block}
            top={top}
            height={blockHeightFor(timeHeight, contentHeight)}
            now={now}
            bots={bots}
            onSelect={() => useGrove.getState().setSelected(day)}
            onOpenBot={(botId) => useGrove.getState().setOpenBot(botId)}
          />
        );
      })}
      {today ? <span className="sr-only">Today</span> : null}
    </div>
  );
}

const START_HOUR = 6;
const END_HOUR = 22;
const ROUTINE_MINUTES = 50;

type TimedBlock = {
  id: string;
  title: string;
  start: number;
  end: number;
  bot?: Bot;
};

type EventFill = TimedBlock & { color: string; duration: number };

function inkOn(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return red * 0.299 + green * 0.587 + blue * 0.114 > 165 ? "#1a2b28" : "#fffaf2";
}

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

function minutesLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, "0")}${suffix}` : `${hour}${suffix}`;
}

function routineBlocks(date: Date, props: GridProps): TimedBlock[] {
  const windowStart = START_HOUR * 60;
  const windowEnd = END_HOUR * 60;
  const blocks: TimedBlock[] = [];
  for (const bot of props.bots) {
    for (const routine of bot.routines) {
      if (!routine.enabled || routine.paused || !routine.days.includes(date.getDay())) continue;
      const [h, m] = routine.time.split(":").map((part) => Number(part));
      const start = (h || 0) * 60 + (m || 0);
      const end = start + ROUTINE_MINUTES;
      if (end <= windowStart || start >= windowEnd) continue;
      blocks.push({
        id: `${bot.id}-${routine.id}`,
        title: routine.title,
        start: Math.max(start, windowStart),
        end: Math.min(end, windowEnd),
        bot,
      });
    }
  }
  return blocks;
}

function eventSpans(date: Date, props: GridProps): EventFill[] {
  const key = dayKey(date);
  const windowStart = START_HOUR * 60;
  const windowEnd = END_HOUR * 60;
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const fills: EventFill[] = [];
  for (const event of props.events) {
    if (event.allDay || !eventOnDay(event, key)) continue;
    const startAt = parseISO(event.start);
    const endAt = parseISO(event.end);
    const start = Math.max(0, (startAt.getTime() - dayStart.getTime()) / 60000);
    const duration = Math.max(0, (endAt.getTime() - startAt.getTime()) / 60000);
    const end = Math.max(start + 1, (endAt.getTime() - dayStart.getTime()) / 60000);
    if (end <= windowStart || start >= windowEnd) continue;
    fills.push({
      id: event.id,
      title: event.title,
      start: Math.max(start, windowStart),
      end: Math.min(end, windowEnd),
      duration,
      color: eventColor(event),
    });
  }
  return fills;
}

function nextStartInColumn(placed: { item: EventFill; col: number }[]) {
  const next = new Map<string, number>();
  const byCol = new Map<number, EventFill[]>();
  for (const entry of placed) {
    const list = byCol.get(entry.col) ?? [];
    list.push(entry.item);
    byCol.set(entry.col, list);
  }
  for (const list of byCol.values()) {
    const ordered = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
    for (let index = 0; index < ordered.length - 1; index += 1) {
      const current = ordered[index]!;
      const following = ordered[index + 1]!;
      if (following.start >= current.end) next.set(current.id, following.start);
    }
  }
  return next;
}

function googleSource(fill: EventFill): SourceSpan {
  return {
    id: fill.id,
    title: fill.title,
    start: fill.start,
    end: fill.end,
    source: "google",
    color: fill.color,
    duration: fill.duration,
  };
}

function botSource(block: TimedBlock): SourceSpan {
  return {
    id: block.id,
    title: block.title,
    start: block.start,
    end: block.end,
    source: "bot",
    color: BOT_SPINE_COLOR,
    botId: block.bot?.id,
    botName: block.bot?.name,
  };
}

type GridProps = {
  now: Date;
  focus: Date;
  weekStartsOn: 0 | 1;
  selected: string;
  bots: Bot[];
  events: GEvent[];
  jots: Jot[];
};

function DayCell({
  date,
  muted,
  ...props
}: GridProps & { date: Date; muted?: boolean }) {
  const packed = markersFor(date, props.bots, props.events, props.jots);
  const selected = packed.key === props.selected;
  const today = packed.key === dayKey(props.now);
  const setSelected = useGrove((state) => state.setSelected);
  const hidden = Math.max(0, packed.botHits.length - 3);
  const hiddenJots = Math.max(0, packed.dayJots.length - 2);
  return (
    <div className={cn("min-h-24 rounded-xl p-1 sm:min-h-32", muted && "opacity-45", today && "bg-mist", selected && "ring-2 ring-teal")}>
      <button
        type="button"
        onClick={() => setSelected(packed.key)}
        className={cn(
          "flex size-7 items-center justify-center rounded-full text-sm tabular-nums",
          today && "bg-teal text-paper",
        )}
        aria-current={today ? "date" : undefined}
        aria-pressed={selected}
      >
        {format(date, "d")}
      </button>
      <div className="mt-1 flex flex-wrap items-center gap-0.5">
        {packed.botHits.slice(0, 3).map((bot) => (
          <button key={bot.id} type="button" className="size-5" onClick={() => useGrove.getState().setOpenBot(bot.id)} aria-label={bot.name}>
            <Robot bot={bot} now={props.now} status={statusFor(bot, props.now)} className="size-5" />
          </button>
        ))}
        {hidden > 0 ? <span className="text-xs text-mute">+{hidden}</span> : null}
        {packed.dayEvents.length > 0 ? (
          <span className="size-2 rounded-full bg-teal" title={packed.dayEvents.map((event) => event.title).join(", ")} />
        ) : null}
        {packed.dayJots.slice(0, 2).map((jot) => {
          const done = jotDoneOn(jot, date);
          return (
            <button
              key={jot.id}
              type="button"
              aria-label={`${done ? "Restore" : "Check off"} ${jot.title}`}
              aria-pressed={done}
              onClick={() => useGrove.getState().toggleJot(jot.id, packed.key)}
              className="size-3.5 rounded-sm border-2"
              style={{ borderColor: jotSwatch(props.jots, jot, date), backgroundColor: done ? jotSwatch(props.jots, jot, date) : "transparent" }}
            />
          );
        })}
        {hiddenJots > 0 ? <span className="text-xs text-mute">+{hiddenJots}</span> : null}
      </div>
    </div>
  );
}

function AllDayEventChip({ title, color }: { title: string; color: string }) {
  return (
    <p
      className="all-day-chip jot-chip min-w-0 max-w-full flex-1 truncate rounded px-1 py-0.5 text-[11px] leading-4"
      style={{ backgroundColor: color, color: inkOn(color) }}
      title={title}
      data-all-day-chip="true"
    >
      {title}
      <span
        role="tooltip"
        className="jot-chip-tip pointer-events-none absolute bottom-full left-0 z-30 mb-1 max-w-48 rounded-lg bg-ink px-2 py-1 text-[11px] text-paper shadow-card"
      >
        {title}
      </span>
    </p>
  );
}

function AllDayJotChip({ jot, date, color }: { jot: Jot; date: string; color: string }) {
  const done = jot.repeat === "none" ? jot.done : jot.completedOn.includes(date);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        useGrove.getState().toggleJot(jot.id, date);
      }}
      className="jot-chip all-day-chip flex min-w-0 max-w-full flex-1 items-center gap-1 overflow-hidden rounded-md bg-cream px-1 py-0.5 text-left text-[11px] leading-4"
      aria-pressed={done}
      aria-label={jot.title}
      title={jot.title}
      data-jot-chip="true"
    >
      <span className="size-2.5 shrink-0 rounded-sm border-2" style={{ borderColor: color, backgroundColor: done ? color : "transparent" }} />
      <span className={cn("min-w-0 truncate", done && "text-mute line-through")}>{jot.title}</span>
      <span
        role="tooltip"
        className="jot-chip-tip pointer-events-none absolute bottom-full left-0 z-30 mb-1 max-w-48 rounded-lg bg-ink px-2 py-1 text-[11px] text-paper shadow-card"
      >
        {jot.title}
      </span>
    </button>
  );
}

function DayDetail({
  now,
  date,
  bots,
  events,
  jots,
  onHide,
}: {
  now: Date;
  date: Date;
  bots: Bot[];
  events: GEvent[];
  jots: Jot[];
  onHide: () => void;
}) {
  const packed = markersFor(date, bots, events, jots);
  const removeJot = useGrove((state) => state.removeJot);
  return (
    <section className="flex min-h-0 flex-[3] flex-col overflow-hidden rounded-3xl bg-paper shadow-card" data-schedule-panel="true">
      <div className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-2 rounded-t-3xl bg-paper px-4 pt-4 pb-2">
        <h2 className="font-display text-2xl">{format(date, "EEEE, MMM d")}</h2>
        <button
          type="button"
          className="h-9 shrink-0 rounded-full px-3 text-sm text-teal-deep transition-colors hover:bg-mist"
          onClick={onHide}
        >
          Hide
        </button>
      </div>
      <div className="rail-panel min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <DetailBlock title="Routines" empty="No bot routines.">
          {packed.botHits.flatMap((bot) =>
            bot.routines
              .filter((routine) => routine.enabled && !routine.paused && routine.days.includes(date.getDay()))
              .map((routine) => (
                <button
                  key={routine.id}
                  type="button"
                  onClick={() => useGrove.getState().setOpenBot(bot.id)}
                  className="flex h-11 w-full items-center gap-2 text-left text-sm"
                >
                  <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-8" />
                  <span className="truncate">{bot.name} · {routine.title}</span>
                </button>
              )),
          )}
        </DetailBlock>
        <DetailBlock title="Calendar" empty="No events.">
          {packed.dayEvents.map((event) => (
            <p key={event.id} className="flex h-11 items-center gap-2 text-sm">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: eventColor(event) }} />
              <span className="truncate">{formatEventTime(event)} · {event.title}</span>
            </p>
          ))}
        </DetailBlock>
        <DetailBlock title="Jots" empty="Nothing jotted.">
          {packed.dayJots.map((jot) => {
            const done = jotDoneOn(jot, date);
            const color = jotSwatch(jots, jot, date);
            return (
              <div key={jot.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="flex h-11 flex-1 items-center gap-2 text-left text-sm"
                  aria-pressed={done}
                  onClick={() => useGrove.getState().toggleJot(jot.id, packed.key)}
                >
                  <span className="size-4 rounded-sm border-2" style={{ borderColor: color, backgroundColor: done ? color : "transparent" }} />
                  <span className={cn("truncate", done && "text-mute line-through")}>{jot.title}</span>
                </button>
                {jot.repeat !== "none" ? <span className="text-xs text-mute">{jot.repeat}</span> : null}
                <button type="button" className="h-11 px-2 text-xs text-mute" onClick={() => removeJot(jot.id)}>
                  Remove
                </button>
              </div>
            );
          })}
        </DetailBlock>
      </div>
    </section>
  );
}

function DetailBlock({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const list = Array.isArray(children) ? children.flat() : [children];
  const filled = list.some(Boolean);
  return (
    <div>
      <h3 className="text-xs font-medium tracking-wide text-mute uppercase">{title}</h3>
      <div className="mt-1">{filled ? children : <p className="text-sm text-mute">{empty}</p>}</div>
    </div>
  );
}
