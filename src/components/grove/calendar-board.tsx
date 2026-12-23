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
import { calendarHeaderTitle, dayInfoTitle } from "@/lib/grove/calendar-header";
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
  formatMinutesRange,
  jotDoneOn,
  jotOccursOn,
  jotSwatch,
  routineOccursOn,
  statusFor,
  weekdayNames,
  withSampleBots,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot, GEvent, Jot } from "@/lib/grove/types";
import {
  BOT_SPINE_COLOR,
  JOT_SPINE_COLOR,
  type SourceSpan,
} from "@/lib/grove/composite";
import {
  BASE_HOUR_PX,
  GRID_END_HOUR,
  GRID_START_HOUR,
  hourOffset,
  minutesToOffset,
  totalHourHeight,
  uniformHourHeights,
} from "@/lib/grove/hours";
import {
  companionChipBox,
  eventColumnBox,
  layoutWeekDay,
  type TimedEventSpan,
} from "@/lib/grove/week-layout";
import {
  DAY_INFO_SECTIONS,
  dayInfoRoutines,
  dayInfoSections,
  sortDayInfoEvents,
  sortDayInfoJots,
} from "@/lib/grove/day-info";
import { defaultRailOpen } from "@/lib/grove/rail";
import { DayInfoJotList, DayInfoUndoToast, useDayInfoJotRemoval } from "./day-info-jots";
import {
  BLOCK_EDGE_GUTTER_PX,
  readWeekGridMetrics,
  weekGridMetrics,
  type WeekGridMetrics,
} from "@/lib/grove/week-grid";
import { ActivityFeed } from "./activity-feed";
import { CompanionChip } from "./composite-block";
import { EventOverflowChip } from "./event-overflow";
import { TimedEventBlock } from "./timed-event-block";
import { Robot } from "./robot";
import { Roster } from "./roster-strip";
import { CalendarSyncPill } from "./calendar-sync-pill";
import { HomeLiveRunChip } from "./live-run";
import { EventEditor, type EditorState } from "./event-editor";
import { Mailroom } from "./mailroom";
import { eventsFor } from "./shell";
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
  const calendarMode = useGrove((state) => state.calendarMode);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const botsSource = useGrove((state) => state.botsSource);
  const railOpen = useGrove((state) => state.railOpen);
  const setRailOpen = useGrove((state) => state.setRailOpen);
  const showMailroom = useGrove((state) => state.showMailroom);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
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
  const events = eventsFor(now, remote, remoteEvents, showSample, calendarMode);
  const activeBots = withSampleBots(bots, showSampleRunning && botsSource !== "live", now).filter((bot) => !bot.discontinued);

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
    <div className="flex min-h-full min-w-0 flex-col">
      <div className="grove-home-calendar flex shrink-0 min-w-0 flex-col overflow-hidden">
      <div className="grove-board grid h-full min-h-0 min-w-0 gap-3" data-rail={railOpen ? "open" : "closed"}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden">
        <Roster now={now} bots={activeBots} />
        <HomeLiveRunChip />
        <JotComposer selected={selected || today} />
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-paper p-3 shadow-card sm:p-4">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl sm:text-3xl">
              {calendarHeaderTitle(focus)}
            </h2>
            <div className="flex max-w-full flex-wrap items-center justify-end gap-1">
              <CalendarSyncPill />
              <button
                type="button"
                className="h-11 rounded-full px-3 text-sm text-teal-deep transition-colors hover:bg-mist"
                onClick={() => setEditor({ mode: "create", date: selected || today })}
              >
                New event
              </button>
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
              <div className="flex items-center gap-1">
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
                  {calendarMode === "live" && remote === "google"
                    ? "Google Calendar"
                    : showSample
                      ? "Sample calendar"
                      : "Calendar hidden"}
                </span>
              </div>
            </div>
          </div>
          {calendarMode === "live" && remote !== "google" && remote !== "idle" ? (
            <p className="mb-3 text-sm text-mute">
              {remoteMessage || "Waiting for first routine sync."}{" "}
              {showSample ? "Showing sample days." : null}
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
              railOpen={railOpen}
              onEdit={(event) => setEditor({ mode: "edit", event })}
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
        <aside
          id="day-rail"
          className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden"
          data-day-rail="true"
          style={{ minHeight: 0, height: "100%" }}
        >
          <DayDetail
            now={now}
            date={selectedDate}
            bots={sources.bots ? activeBots : []}
            events={sources.events ? events : []}
            jots={sources.jots ? jots : []}
            onEdit={(event) => setEditor({ mode: "edit", event })}
            onHide={() => {
              railTouched.current = true;
              setRailOpen(false);
            }}
          />
          <div className="flex min-h-[160px] min-w-0 flex-[2] flex-col overflow-hidden" data-activity-slot="true">
            <ActivityFeed />
          </div>
        </aside>
      ) : null}
      </div>
      </div>
      {showMailroom ? (
        <Mailroom
          selectedDay={selected || today}
          onSendToCalendar={(draft) =>
            setEditor({
              mode: "create",
              date: selected || today,
              title: draft.title,
              description: draft.description,
            })
          }
        />
      ) : null}
      {editor ? <EventEditor state={editor} onClose={() => setEditor(null)} /> : null}
    </div>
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

function allDayRowHeight(days: Date[], events: GEvent[], jots: Jot[]) {
  const maxChips = days.reduce((max, date) => {
    const key = dayKey(date);
    const count =
      events.filter((event) => event.allDay && eventOnDay(event, key)).length +
      jots.filter((jot) => jotOccursOn(jot, date)).length;
    return Math.max(max, count);
  }, 1);
  return Math.max(32, 8 + maxChips * 20);
}

function markersFor(date: Date, bots: Bot[], events: GEvent[], jots: Jot[]) {
  const key = dayKey(date);
  const botHits = bots.filter((bot) => bot.routines.some((routine) => routineOccursOn(routine, date)));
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
    <div className="min-h-0 overflow-x-auto" data-week-grid="true">
      <div className="w-full">
        <div className="grid grid-cols-[3.25rem_repeat(7,minmax(4.5rem,1fr))] border-b border-line/70">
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
        <div
          className="grid grid-cols-[3.25rem_repeat(7,minmax(4.5rem,1fr))] overflow-visible border-b border-line/70"
          data-all-day-row="true"
          style={{ minHeight: allDayRowHeight(days, props.events, props.jots) }}
        >
          <div className="px-1 py-1 text-[11px] leading-6 text-mute">all day</div>
          {days.map((date) => {
            const key = dayKey(date);
            const jots = props.jots.filter((jot) => jotOccursOn(jot, date));
            const allDay = props.events.filter((event) => event.allDay && eventOnDay(event, key));
            return (
              <div
                key={key}
                onClick={() => useGrove.getState().setSelected(key)}
                className={cn(
                  "all-day-cell flex min-w-0 flex-col items-stretch gap-0.5 overflow-visible border-l border-line/50 px-1 py-0.5",
                  key === props.selected && "bg-[#e4f3ef] shadow-[inset_3px_0_0_#0e7c72]",
                )}
                data-all-day-cell="true"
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
          jots={props.jots}
          railOpen={Boolean(props.railOpen)}
          onEdit={props.onEdit}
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
  jots,
  railOpen,
  onEdit,
}: {
  days: Date[];
  hours: number[];
  now: Date;
  selected: string;
  nowVisible: boolean;
  nowMinutes: number;
  bots: Bot[];
  events: GEvent[];
  jots: Jot[];
  railOpen: boolean;
  onEdit?: (event: GEvent) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<WeekGridMetrics>(() => weekGridMetrics(0));
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const heights = uniformHourHeights(START_HOUR, END_HOUR, BASE_HOUR_PX);
  const models = days.map((date) => {
    const fills = eventSpans(date, { now, focus: date, weekStartsOn: 0, selected, bots, events, jots });
    const routines = routineBlocks(date, { now, focus: date, weekStartsOn: 0, selected, bots, events, jots });
    const timedJots = jotSpans(date, jots);
    return {
      date,
      fills,
      companions: [...routines.map(botSource), ...timedJots],
    };
  });
  const nowTop = minutesToOffset(nowMinutes, START_HOUR, heights);

  useLayoutEffect(() => {
    const node = gridRef.current;
    if (!node) return;
    const measure = () => {
      setMetrics(readWeekGridMetrics(node));
      const next: Record<string, number> = {};
      node.querySelectorAll<HTMLElement>("[data-day-column]").forEach((column) => {
        const day = column.dataset.day;
        if (!day) return;
        const borderLeft = Number.parseFloat(getComputedStyle(column).borderLeftWidth) || 0;
        next[day] = Math.max(0, column.getBoundingClientRect().width - borderLeft);
      });
      setColumnWidths(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.querySelectorAll("[data-day-column]").forEach((column) => observer.observe(column));
    return () => observer.disconnect();
  }, [railOpen]);

  return (
    <div
      ref={gridRef}
      className="relative grid grid-cols-[3.25rem_repeat(7,minmax(4.5rem,1fr))]"
      style={{ height: totalHourHeight(heights) }}
      data-week-hours="true"
      data-column-width={metrics.columnWidth || undefined}
      data-block-width={metrics.blockWidth || undefined}
    >
      <div className="relative" data-time-gutter="true">
        {hours.map((hour, index) => (
          <span
            key={hour}
            className="absolute right-1 -translate-y-1/2 text-[11px] text-mute"
            style={{ top: hour === START_HOUR ? 8 : hourOffset(index, heights) }}
          >
            {hourLabel(hour)}
          </span>
        ))}
      </div>
      {models.map(({ date, fills, companions }) => {
        const key = dayKey(date);
        const columnWidth =
          columnWidths[key] > 0 ? columnWidths[key]! : metrics.columnWidth || metrics.blockWidth;
        return (
          <DayColumn
            key={key}
            day={key}
            selected={key === selected}
            hours={hours}
            heights={heights}
            fills={fills}
            companions={companions}
            events={events}
            now={now}
            bots={bots}
            today={key === dayKey(now)}
            columnWidth={columnWidth}
            onEdit={onEdit}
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
  companions,
  events,
  now,
  bots,
  today,
  columnWidth,
  onEdit,
}: {
  day: string;
  selected: boolean;
  hours: number[];
  heights: number[];
  fills: EventFill[];
  companions: SourceSpan[];
  events: GEvent[];
  now: Date;
  bots: Bot[];
  today: boolean;
  columnWidth: number;
  onEdit?: (event: GEvent) => void;
}) {
  const innerWidth = Math.max(0, columnWidth - BLOCK_EDGE_GUTTER_PX * 2);
  const layout = layoutWeekDay({
    events: fills,
    companions,
    columnWidth: innerWidth,
    heights,
    startHour: START_HOUR,
  });
  const eventsById = new Map(events.map((event) => [event.id, event]));

  return (
    <div
      onClick={() => useGrove.getState().setSelected(day)}
      className={cn("relative border-l border-line/50", selected && "bg-[#e4f3ef] shadow-[inset_3px_0_0_#0e7c72]")}
      data-day-column="true"
      data-day={day}
    >
      {hours.map((hour, index) => (
        <div
          key={hour}
          data-hour-row={hour}
          className="hour-row border-t border-line/50"
          style={{ height: heights[index] ?? BASE_HOUR_PX }}
        />
      ))}
      {layout.events.map((placed) => {
        const box = eventColumnBox(placed.col, placed.cols, innerWidth);
        const source = eventsById.get(placed.item.id);
        return (
          <TimedEventBlock
            key={placed.item.id}
            event={placed.item}
            top={placed.top}
            height={placed.height}
            left={box.left}
            width={box.width}
            titleInset={placed.titleInset}
            onOpen={() => {
              useGrove.getState().setSelected(day);
              if (source) onEdit?.(source);
            }}
          />
        );
      })}
      {layout.overflow.map((slot) => {
        const box = eventColumnBox(slot.col, slot.cols, innerWidth);
        return (
          <EventOverflowChip
            key={slot.id}
            count={slot.events.length}
            events={slot.events.map((item) => ({
              id: item.id,
              title: item.title,
              startLabel: formatMinutesRange(item.start, item.end),
              endLabel: "",
              color: item.color,
              ink: "#1a2b28",
            }))}
            style={{
              top: slot.top,
              height: Math.max(18, Math.min(slot.height, 26)),
              left: box.left,
              width: box.width,
            }}
          />
        );
      })}
      {layout.companions.map((chip) => {
        const box = companionChipBox(chip, columnWidth);
        return (
          <CompanionChip
            key={chip.id}
            chip={chip}
            top={chip.top}
            left={box.left}
            width={box.width}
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

const START_HOUR = GRID_START_HOUR;
const END_HOUR = GRID_END_HOUR;
const ROUTINE_MINUTES = 50;

type TimedBlock = {
  id: string;
  title: string;
  start: number;
  end: number;
  bot?: Bot;
};

type EventFill = TimedEventSpan;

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

function routineBlocks(date: Date, props: GridProps): TimedBlock[] {
  const windowStart = START_HOUR * 60;
  const windowEnd = END_HOUR * 60;
  const blocks: TimedBlock[] = [];
  for (const bot of props.bots) {
    for (const routine of bot.routines) {
      if (!routineOccursOn(routine, date)) continue;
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
      location: event.location,
    });
  }
  return fills;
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

function jotSpans(date: Date, jots: Jot[]): SourceSpan[] {
  const windowStart = START_HOUR * 60;
  const windowEnd = END_HOUR * 60;
  return jots.flatMap((jot) => {
    if (!jotOccursOn(jot, date)) return [];
    const timed = jot as Jot & { time?: string; minutes?: number };
    if (!timed.time && timed.minutes == null) return [];
    const start =
      timed.minutes ??
      (() => {
        const [h, m] = (timed.time ?? "0:00").split(":").map((part) => Number(part));
        return (h || 0) * 60 + (m || 0);
      })();
    const end = start + 30;
    if (end <= windowStart || start >= windowEnd) return [];
    return [
      {
        id: jot.id,
        title: jot.title,
        start: Math.max(start, windowStart),
        end: Math.min(end, windowEnd),
        source: "jot" as const,
        color: JOT_SPINE_COLOR,
      },
    ];
  });
}

type GridProps = {
  now: Date;
  focus: Date;
  weekStartsOn: 0 | 1;
  selected: string;
  bots: Bot[];
  events: GEvent[];
  jots: Jot[];
  railOpen?: boolean;
  onEdit?: (event: GEvent) => void;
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
      className="all-day-chip jot-chip w-full min-w-0 max-w-full truncate rounded px-1 py-0.5 text-[11px] leading-4"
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
      className="jot-chip all-day-chip flex w-full min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-md bg-cream px-1 py-0.5 text-left text-[11px] leading-4"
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
  onEdit,
}: {
  now: Date;
  date: Date;
  bots: Bot[];
  events: GEvent[];
  jots: Jot[];
  onHide: () => void;
  onEdit: (event: GEvent) => void;
}) {
  const packed = markersFor(date, bots, events, jots);
  const dayEvents = sortDayInfoEvents(packed.dayEvents);
  const dayJots = sortDayInfoJots(packed.dayJots);
  const dayRoutines = dayInfoRoutines(bots, date);
  const sections = dayInfoSections();
  const jotRemoval = useDayInfoJotRemoval(packed.key);
  const undoOpen = Boolean(jotRemoval.toast);
  return (
    <section
      className="day-info-card relative flex min-h-0 flex-[3] flex-col overflow-hidden rounded-3xl bg-paper shadow-card"
      data-schedule-panel="true"
      data-day-info-card="true"
      style={{ minHeight: 0, overflow: "hidden", position: "relative" }}
    >
      <div className="day-info-title-bar rounded-t-3xl" data-day-info-title-bar="true">
        <h2 className="day-info-title" data-day-info-title="true">
          {dayInfoTitle(date)}
        </h2>
        <button
          type="button"
          className="day-info-hide h-9 shrink-0 rounded-full px-3 text-sm text-teal-deep transition-colors hover:bg-mist"
          onClick={onHide}
        >
          Hide
        </button>
      </div>
      <div
        className="rail-panel min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4"
        data-day-info-scroll="true"
        style={{ minHeight: 0, overflowY: "auto" }}
      >
        {sections.map((section) => {
          if (section.id === "calendar") {
            return (
              <DayInfoSection key={section.id} section={section} count={dayEvents.length}>
                {dayEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    className="flex h-11 w-full items-center gap-2 text-left text-sm"
                    data-day-info-event="true"
                    data-all-day={event.allDay ? "true" : "false"}
                    onClick={() => onEdit(event)}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: eventColor(event) }} />
                    <span className="min-w-0 truncate">
                      {formatEventTime(event)} · {event.title}
                      {event.location ? ` · ${event.location}` : ""}
                      {event.pendingSync ? " · Pending sync" : ""}
                    </span>
                  </button>
                ))}
              </DayInfoSection>
            );
          }
          if (section.id === "jots") {
            return (
              <DayInfoSection
                key={section.id}
                section={section}
                count={dayJots.length}
                filled={
                  dayJots.length > 0 ||
                  jotRemoval.exiting.some((item) => item.dateKey === packed.key)
                }
              >
                <DayInfoJotList
                  date={date}
                  dateKey={packed.key}
                  jots={jots}
                  dayJots={dayJots}
                  removal={jotRemoval}
                />
              </DayInfoSection>
            );
          }
          return (
            <DayInfoSection key={section.id} section={section} count={dayRoutines.length}>
              {dayRoutines.map(({ bot, routine }) => (
                <button
                  key={routine.id}
                  type="button"
                  onClick={() => useGrove.getState().setOpenBot(bot.id)}
                  className="flex h-11 w-full items-center gap-2 text-left text-sm"
                  data-day-info-routine="true"
                >
                  <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-8" />
                  <span className="truncate">{bot.name} · {routine.title}</span>
                </button>
              ))}
            </DayInfoSection>
          );
        })}
      </div>
      {undoOpen ? (
        <div className="shrink-0 px-3 pb-3 pt-1">
          <DayInfoUndoToast removal={jotRemoval} />
        </div>
      ) : null}
    </section>
  );
}

function DayInfoSection({
  section,
  count,
  children,
  filled,
}: {
  section: (typeof DAY_INFO_SECTIONS)[keyof typeof DAY_INFO_SECTIONS];
  count: number;
  children: React.ReactNode;
  filled?: boolean;
}) {
  const list = Array.isArray(children) ? children.flat() : [children];
  const hasItems = filled ?? list.some(Boolean);
  return (
    <section
      role="group"
      aria-labelledby={section.headingId}
      data-day-info-section={section.id}
    >
      <div className="day-info-header" data-day-info-header={section.id}>
        <h3 id={section.headingId} className="day-info-heading">
          {section.label}
        </h3>
        <span className="day-info-count" data-day-info-count={section.id}>
          {count}
        </span>
      </div>
      <div className="mt-1">
        {hasItems ? children : (
          <p className="day-info-empty" data-day-info-empty={section.id}>
            {section.empty}
          </p>
        )}
      </div>
    </section>
  );
}
