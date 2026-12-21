import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  addDays,
  endOfMonth,
  endOfWeek,
  max,
  min,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { BookOpen, Bot, CalendarDays, Search, Settings } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { redirectToLoginIfRequired } from "@/lib/app-data/login";
import { useRefetchWhenConnectorReady } from "@/lib/app-data/use-connector-readiness";
import { cn } from "@/lib/cn";
import { syncGoogleCalendar } from "@/lib/grove/calendar.functions";
import { isStaticPagesRuntime, resolveDisplayedEvents } from "@/lib/grove/google-calendar";
import { densityLevel, densityScore, openCount, sampleEvents } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { CalendarSyncMode, GEvent, RemoteKind, ViewMode, WeekStart } from "@/lib/grove/types";
import { useNow } from "./clock";
import { DensityChip, DensityScene } from "./density";
import { BotPanel } from "./bot-panel";
import { SearchDialog } from "./search-dialog";
import { useEscape } from "./ui";

const NAV = [
  { to: "/", label: "Calendar", icon: CalendarDays },
  { to: "/bots", label: "Bot roster", icon: Bot },
  { to: "/memoire", label: "Memoire", icon: BookOpen },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const onCalendar = path === "/";
  const density = useDensityReading();

  return (
    <div className="flex h-dvh overflow-hidden bg-cream text-ink">
      <aside className="hidden h-full w-56 shrink-0 flex-col border-r border-line/80 px-4 py-6 md:flex">
        <Link to="/" className="px-2">
          <p className="font-display text-3xl leading-none">Grove</p>
          <p className="mt-1 text-sm text-mute">Days, bots, and the room they leave.</p>
        </Link>
        <nav className="mt-8 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {NAV.map((item) => {
            const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex h-11 shrink-0 items-center gap-3 rounded-2xl px-3 text-sm font-medium",
                  active ? "bg-mist text-teal-deep" : "text-ink hover:bg-paper",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        {onCalendar && density ? (
          <div className="mt-4 shrink-0">
            <DensityScene level={density.level} count={density.count} className="w-full" />
          </div>
        ) : null}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {onCalendar ? null : (
          <header className="z-30 flex shrink-0 items-center gap-2 border-b border-line/70 bg-cream/90 px-3 py-3 backdrop-blur-md md:px-6">
            <p className="min-w-0 flex-1 font-display text-2xl leading-none">Grove</p>
            <SearchButton />
          </header>
        )}
        <CalendarSync />
        <main className={cn("min-h-0 min-w-0 flex-1 px-3 md:px-6", onCalendar ? "flex flex-col overflow-hidden py-3" : "overflow-y-auto py-4")}>{children}</main>
        {onCalendar && density ? <MobileDensity level={density.level} count={density.count} /> : null}
        <div className="h-16 shrink-0 md:hidden" />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-paper md:hidden">
        {NAV.map((item) => {
          const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs",
                active ? "text-teal-deep" : "text-mute",
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {item.label.split(" ")[0]}
            </Link>
          );
        })}
      </nav>
      <BotPanel />
      <SearchDialog />
    </div>
  );
}

function SearchButton() {
  return (
    <button
      type="button"
      className="inline-flex size-11 items-center justify-center rounded-full bg-paper text-ink shadow-card"
      onClick={() => useGrove.getState().setSearchOpen(true)}
      aria-label="Search"
      id="open-search"
    >
      <Search className="size-4" aria-hidden="true" />
    </button>
  );
}

function MobileDensity({ level, count }: { level: ReturnType<typeof densityLevel>; count: number }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEscape(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [open]);
  return (
    <div ref={rootRef} className={cn("relative shrink-0 px-3 pt-1 pb-2 md:hidden", open ? "z-40" : "z-10")}>
      {open ? (
        <div className="absolute bottom-full left-3 mb-2 max-h-[calc(100dvh-9rem)] w-56 max-w-[calc(100vw-1.5rem)] overflow-y-auto">
          <DensityScene level={level} count={count} compact className="w-full" />
        </div>
      ) : null}
      <DensityChip level={level} open={open} onToggle={() => setOpen((value) => !value)} />
    </div>
  );
}

function useDensityReading() {
  const now = useNow();
  const jots = useGrove((state) => state.jots);
  const showSample = useGrove((state) => state.showSample);
  const remote = useGrove((state) => state.remote);
  const remoteEvents = useGrove((state) => state.remoteEvents);
  const calendarMode = useGrove((state) => state.calendarMode);
  const selected = useGrove((state) => state.selected);
  if (!now) return null;
  const events = eventsFor(now, remote, remoteEvents, showSample, calendarMode);
  const picked = selected ? parseISO(selected) : now;
  const anchor = picked < startOfDay(now) ? startOfDay(now) : startOfDay(picked);
  return {
    level: densityLevel(densityScore(anchor, jots, events)),
    count: openCount(anchor, 7, jots, events),
  };
}

export function eventsFor(
  now: Date,
  remote: RemoteKind,
  remoteEvents: GEvent[],
  showSample: boolean,
  calendarMode: CalendarSyncMode = "live",
): GEvent[] {
  return resolveDisplayedEvents({
    mode: calendarMode,
    remote,
    remoteEvents,
    showSample,
    sample: sampleEvents(now),
  });
}

export function visibleCalendarRange(
  now: Date,
  cursor: string,
  view: ViewMode,
  weekStartsOn: WeekStart,
): { timeMin: string; timeMax: string } {
  const anchor = cursor ? parseISO(cursor) : now;
  const visibleStart =
    view === "week"
      ? startOfWeek(anchor, { weekStartsOn })
      : startOfWeek(startOfMonth(anchor), { weekStartsOn });
  const visibleEnd =
    view === "week"
      ? addDays(startOfWeek(anchor, { weekStartsOn }), 7)
      : addDays(endOfWeek(endOfMonth(anchor), { weekStartsOn }), 1);
  const timeMin = addDays(min([startOfDay(now), visibleStart]), -1);
  const timeMax = addDays(max([addDays(startOfDay(now), 28), visibleEnd]), 1);
  return { timeMin: timeMin.toISOString(), timeMax: timeMax.toISOString() };
}

function CalendarSync() {
  const now = useNow();
  const cursor = useGrove((state) => state.cursor);
  const view = useGrove((state) => state.view);
  const weekStartsOn = useGrove((state) => state.weekStartsOn);
  const calendarMode = useGrove((state) => state.calendarMode);
  const selectedCalendarIds = useGrove((state) => state.selectedCalendarIds);
  const setRemote = useGrove((state) => state.setRemote);
  const setRemoteCalendars = useGrove((state) => state.setRemoteCalendars);
  const setLastSyncedAt = useGrove((state) => state.setLastSyncedAt);
  const range = now ? visibleCalendarRange(now, cursor, view, weekStartsOn) : null;

  const staticSite = isStaticPagesRuntime();
  const query = useQuery({
    queryKey: ["gcal", range?.timeMin, range?.timeMax, selectedCalendarIds],
    enabled: Boolean(range) && !staticSite && calendarMode === "live",
    queryFn: () =>
      withCalendarTimeout(
        syncGoogleCalendar({
          data: {
            timeMin: range!.timeMin,
            timeMax: range!.timeMax,
            selectedCalendarIds,
          },
        }),
      ),
    staleTime: 60_000,
    retry: 0,
  });

  const pending = query.data?.pending === true;
  const waitStatus = useRefetchWhenConnectorReady(pending, () => {
    void query.refetch();
  });

  useEffect(() => {
    if (staticSite || calendarMode === "sample") {
      setRemote("idle", []);
      return;
    }
    if (query.isError) {
      const message =
        query.error instanceof Error && query.error.message
          ? query.error.message
          : "Couldn't load Google Calendar.";
      setRemote("error", [], message, "", "error");
      return;
    }
    const data = query.data;
    if (!data) return;
    if (data.ok) {
      setRemoteCalendars(data.calendars);
      setLastSyncedAt(new Date().toISOString());
      setRemote("google", data.events);
      return;
    }
    if (data.loginRequired) {
      setRemote("login", [], data.errorMessage ?? "Continue with Grok to load your calendar.", data.loginUrl, "login");
      return;
    }
    if (data.pending) {
      if (waitStatus === "not_embedded" || waitStatus === "timed_out") {
        setRemote(
          "error",
          [],
          waitStatus === "not_embedded"
            ? "Open this app from Grok to load your calendar."
            : "Google Calendar is taking longer than usual. Try Sync now.",
          "",
          "error",
        );
        return;
      }
      setRemote("pending", [], "Google Calendar is still connecting.", "", "pending");
      return;
    }
    setRemote("error", [], data.errorMessage ?? "Couldn't load Google Calendar.", "", data.errorKind ?? "error");
  }, [calendarMode, query.data, query.isError, setLastSyncedAt, setRemote, setRemoteCalendars, staticSite, waitStatus]);

  return null;
}

const CALENDAR_SYNC_TIMEOUT_MS = 15_000;

function withCalendarTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Google Calendar sync timed out.")), CALENDAR_SYNC_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function continueCalendarLogin() {
  const { loginUrl, remote } = useGrove.getState();
  if (remote !== "login" || !loginUrl) return;
  redirectToLoginIfRequired({
    ok: false,
    data: null,
    loginRequired: true,
    loginUrl,
  });
}
