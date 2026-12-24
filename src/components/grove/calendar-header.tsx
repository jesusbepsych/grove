import { CalendarDays, ChevronDown, Filter, Plus, Search } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { cn } from "@/lib/cn";
import {
  CALENDAR_VIEWS,
  calendarHeaderTitle,
  calendarSyncStatusCopy,
  calendarSyncTooltip,
  stepperShiftLabels,
  SYNC_DOT_COLORS,
  syncDotState,
} from "@/lib/grove/calendar-header";
import { dayKey } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { ViewMode } from "@/lib/grove/types";
import { useManualCalendarSync } from "@/lib/grove/use-manual-calendar-sync";

const VIEW_LABEL: Record<ViewMode, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

export function CalendarHeader({
  now,
  focus,
  today,
  view,
  filtersOpen,
  filterCount,
  filtersButtonRef,
  onView,
  onPrev,
  onNext,
  onToday,
  onSearch,
  onToggleFilters,
  onNewEvent,
}: {
  now: Date;
  focus: Date;
  today: string;
  view: ViewMode;
  filtersOpen: boolean;
  filterCount: number;
  filtersButtonRef: RefObject<HTMLButtonElement | null>;
  onView: (view: ViewMode) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onSearch: () => void;
  onToggleFilters: () => void;
  onNewEvent: () => void;
}) {
  const width = useViewportWidth();
  const compact = width < 640;
  const narrow = width < 900;
  const mid = width >= 900 && width < 1200;
  const collapsedView = width < 1200;
  const labels = stepperShiftLabels(view);
  const onTodayAlready = dayKey(focus) === today;
  const searchOnTitle = narrow && !compact;

  const stepper = (
    <div className="cal-stepper" role="group" aria-label="Date navigation">
      <button type="button" className="cal-stepper-prev" aria-label={labels.prev} onClick={onPrev}>
        ‹
      </button>
      <button
        type="button"
        className="cal-stepper-today"
        aria-current="date"
        aria-disabled={onTodayAlready}
        onClick={() => {
          if (!onTodayAlready) onToday();
        }}
      >
        Today
      </button>
      <button type="button" className="cal-stepper-next" aria-label={labels.next} onClick={onNext}>
        ›
      </button>
    </div>
  );

  const searchButton = (
    <button type="button" className="cal-icon-btn" aria-label="Search events" onClick={onSearch}>
      <Search className="cal-icon" aria-hidden="true" />
    </button>
  );

  return (
    <header className="cal-header">
      <div className="title-row">
        <h1>{calendarHeaderTitle(focus)}</h1>
        {compact ? null : stepper}
        {searchOnTitle ? <span className="cal-title-search">{searchButton}</span> : null}
      </div>
      <CalendarSyncStatus now={now} />
      <div className="toolbar" role="toolbar" aria-label="Calendar controls">
        {compact ? stepper : null}
        <ViewControl view={view} collapsed={collapsedView} iconOnly={compact} onView={onView} />
        {compact ? null : <hr className="divider" />}
        {searchOnTitle ? null : searchButton}
        <button
          ref={filtersButtonRef}
          type="button"
          className={cn("cal-filters", (mid || narrow) && "cal-filters-icon", filtersOpen && "is-open", filterCount > 0 && "is-active")}
          aria-expanded={filtersOpen}
          aria-controls="filter-panel"
          aria-label={filterCount > 0 ? `Filters, ${filterCount} applied` : "Filters"}
          title={mid || narrow ? "Filters" : undefined}
          onClick={onToggleFilters}
        >
          <Filter className="cal-icon" aria-hidden="true" fill={filterCount > 0 ? "currentColor" : "none"} />
          {mid || narrow ? null : <span>Filters</span>}
          {filterCount > 0 ? <span className="cal-filter-badge">{filterCount}</span> : null}
        </button>
        <span className="spacer" />
        <button
          type="button"
          className={cn("cal-primary", narrow && "cal-primary-icon")}
          aria-label="New event"
          onClick={onNewEvent}
        >
          <Plus className="cal-plus" aria-hidden="true" />
          {narrow ? null : <span>New event</span>}
        </button>
      </div>
    </header>
  );
}

function ViewControl({
  view,
  collapsed,
  iconOnly,
  onView,
}: {
  view: ViewMode;
  collapsed: boolean;
  iconOnly: boolean;
  onView: (view: ViewMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setOpen(false);
  }, [collapsed, view]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const move = (nextIndex: number) => {
    const clamped = (nextIndex + CALENDAR_VIEWS.length) % CALENDAR_VIEWS.length;
    const next = CALENDAR_VIEWS[clamped]!;
    onView(next);
    buttonsRef.current[clamped]?.focus();
  };

  const onRadioKey = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      move(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      move(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(0);
    } else if (event.key === "End") {
      event.preventDefault();
      move(CALENDAR_VIEWS.length - 1);
    }
  };

  if (collapsed) {
    return (
      <div className="cal-view-menu" ref={rootRef}>
        <button
          type="button"
          className="cal-view-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`View, ${VIEW_LABEL[view]}`}
          title={`View, ${VIEW_LABEL[view]}`}
          onClick={() => setOpen((value) => !value)}
        >
          {iconOnly ? <CalendarDays className="cal-icon" aria-hidden="true" /> : <span>{VIEW_LABEL[view]}</span>}
          {iconOnly ? null : <ChevronDown className="cal-caret" aria-hidden="true" />}
        </button>
        {open ? (
          <div className="cal-view-list" role="listbox" id={menuId} aria-label="View">
            {CALENDAR_VIEWS.map((mode) => (
              <button
                key={mode}
                type="button"
                role="option"
                aria-selected={view === mode}
                className={cn("cal-view-option", view === mode && "is-active")}
                onClick={() => {
                  onView(mode);
                  setOpen(false);
                }}
              >
                {VIEW_LABEL[mode]}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="view" role="radiogroup" aria-label="View">
      {CALENDAR_VIEWS.map((mode, index) => {
        const checked = view === mode;
        return (
          <button
            key={mode}
            ref={(node) => {
              buttonsRef.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            className={cn(checked && "is-active")}
            onClick={() => onView(mode)}
            onKeyDown={(event) => onRadioKey(event, index)}
          >
            {VIEW_LABEL[mode]}
          </button>
        );
      })}
    </div>
  );
}

function CalendarSyncStatus({ now }: { now: Date }) {
  const remote = useGrove((state) => state.remote);
  const calendarMode = useGrove((state) => state.calendarMode);
  const lastSyncedAt = useGrove((state) => state.lastSyncedAt);
  const pendingSyncCount = useGrove((state) => state.pendingSyncCount);
  const manual = useManualCalendarSync();
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  useEffect(() => {
    const syncOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  const offline = remote === "error" || !online;
  const copy = calendarSyncStatusCopy({
    calendarMode,
    lastSyncedAt,
    remote,
    now,
    syncing: manual.phase === "syncing",
    notice: manual.phase === "idle" ? "" : manual.label,
  });
  const tooltip = calendarSyncTooltip(lastSyncedAt, manual.detail);
  const dot = syncDotState({ lastSyncedAt, now, offline });

  const pendingNote = pendingSyncCount > 0 ? " Pending sync." : "";

  return (
    <p
      className="status"
      aria-live="polite"
      title={`${tooltip}${pendingNote}`}
      tabIndex={0}
      onClick={() => {
        void manual.start();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          void manual.start();
        }
      }}
    >
      <span className="dot" style={{ background: SYNC_DOT_COLORS[dot] }} aria-hidden="true" />
      {copy}
    </p>
  );
}

function useViewportWidth() {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1440 : window.innerWidth));
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return width;
}
