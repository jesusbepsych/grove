import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { addDays, endOfMonth, format, max, min, parseISO, startOfDay, startOfMonth } from "date-fns";
import { BookOpen, Bot, CalendarDays, Search, Settings } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { redirectToLoginIfRequired } from "@/lib/app-data/login";
import { useRefetchWhenConnectorReady } from "@/lib/app-data/use-connector-readiness";
import { cn } from "@/lib/cn";
import { searchCalendar } from "@/lib/grove/calendar.functions";
import { densityLevel, densityScore, openCount, sampleEvents } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { GEvent } from "@/lib/grove/types";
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
  const now = useNow();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const view = useGrove((state) => state.view);
  const setView = useGrove((state) => state.setView);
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
        <header className="z-30 flex shrink-0 items-center gap-2 border-b border-line/70 bg-cream/90 px-3 py-3 backdrop-blur-md md:px-6">
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl leading-none md:hidden">Grove</p>
            <p className="hidden text-sm text-mute md:block">
              {now ? format(now, "EEEE, MMMM d") : "Loading your days"}
            </p>
          </div>
          <SearchButton />
          {onCalendar ? (
            <div className="flex rounded-full bg-paper p-1 shadow-card">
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
          ) : null}
        </header>
        <CalendarSync />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">{children}</main>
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
  const selected = useGrove((state) => state.selected);
  if (!now) return null;
  const events = eventsFor(now, remote, remoteEvents, showSample);
  const picked = selected ? parseISO(selected) : now;
  const anchor = picked < startOfDay(now) ? startOfDay(now) : startOfDay(picked);
  return {
    level: densityLevel(densityScore(anchor, jots, events)),
    count: openCount(anchor, 7, jots, events),
  };
}

export function eventsFor(
  now: Date,
  remote: ReturnType<typeof useGrove.getState>["remote"],
  remoteEvents: GEvent[],
  showSample: boolean,
): GEvent[] {
  if (remote === "google") return remoteEvents;
  if (showSample) return sampleEvents(now);
  return [];
}

function CalendarSync() {
  const now = useNow();
  const cursor = useGrove((state) => state.cursor);
  const setRemote = useGrove((state) => state.setRemote);
  const anchor = now && cursor ? parseISO(cursor) : now;
  const range = now && anchor
    ? {
        timeMin: min([startOfDay(now), startOfMonth(anchor)]).toISOString(),
        timeMax: max([addDays(startOfDay(now), 28), addDays(endOfMonth(anchor), 28)]).toISOString(),
      }
    : null;

  const staticSite = import.meta.env.BASE_URL !== "/";
  const query = useQuery({
    queryKey: ["gcal", range?.timeMin, range?.timeMax],
    enabled: Boolean(range) && !staticSite,
    queryFn: () => searchCalendar({ data: range! }),
    staleTime: 60_000,
  });

  const pending = query.data?.pending === true;
  useRefetchWhenConnectorReady(pending, () => {
    void query.refetch();
  });

  useEffect(() => {
    const data = query.data;
    if (!data) return;
    if (data.ok) {
      setRemote("google", data.events);
      return;
    }
    if (data.loginRequired) {
      setRemote("login", [], data.errorMessage ?? "Continue with Grok to load your calendar.", data.loginUrl);
      return;
    }
    if (data.pending) {
      setRemote("pending", [], "Google Calendar is still connecting.");
      return;
    }
    setRemote("error", [], data.errorMessage ?? "Couldn't load Google Calendar.");
  }, [query.data, setRemote]);

  return null;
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
