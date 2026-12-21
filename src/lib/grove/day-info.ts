import { eventMinutes } from "./model.ts";
import type { Bot, GEvent, Jot, Routine } from "./types.ts";

export const DAY_INFO_SECTION_ORDER = ["calendar", "jots", "routines"] as const;

export type DayInfoSectionId = (typeof DAY_INFO_SECTION_ORDER)[number];

export const DAY_INFO_SECTIONS: Record<
  DayInfoSectionId,
  { id: DayInfoSectionId; label: string; empty: string; headingId: string }
> = {
  calendar: {
    id: "calendar",
    label: "Calendar",
    empty: "No events.",
    headingId: "day-info-calendar",
  },
  jots: {
    id: "jots",
    label: "Jots",
    empty: "Nothing jotted.",
    headingId: "day-info-jots",
  },
  routines: {
    id: "routines",
    label: "Routines",
    empty: "No routines.",
    headingId: "day-info-routines",
  },
};

export type DayInfoRoutine = {
  bot: Bot;
  routine: Routine;
};

type TimedJot = Jot & { time?: string; minutes?: number };

export function dayInfoSections() {
  return DAY_INFO_SECTION_ORDER.map((id) => DAY_INFO_SECTIONS[id]);
}

export function sortDayInfoEvents(events: GEvent[]): GEvent[] {
  return [...events].sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    const byStart = eventMinutes(a) - eventMinutes(b);
    if (byStart !== 0) return byStart;
    return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

export function jotStartMinutes(jot: Jot): number | null {
  const timed = jot as TimedJot;
  if (timed.minutes != null && Number.isFinite(timed.minutes)) return timed.minutes;
  if (!timed.time) return null;
  const [hRaw, mRaw] = timed.time.split(":");
  const hours = Number(hRaw);
  const minutes = Number(mRaw);
  if (!Number.isFinite(hours)) return null;
  return hours * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

export function sortDayInfoJots(jots: Jot[]): Jot[] {
  return [...jots].sort((a, b) => {
    const aStart = jotStartMinutes(a);
    const bStart = jotStartMinutes(b);
    if (aStart == null && bStart == null) return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
    if (aStart == null) return -1;
    if (bStart == null) return 1;
    if (aStart !== bStart) return aStart - bStart;
    return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

export function routineStartMinutes(time: string): number {
  const [hRaw, mRaw] = time.split(":");
  const hours = Number(hRaw);
  const minutes = Number(mRaw);
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

export function dayInfoRoutines(bots: Bot[], date: Date): DayInfoRoutine[] {
  const dow = date.getDay();
  return bots
    .flatMap((bot) =>
      bot.routines
        .filter((routine) => routine.enabled && !routine.paused && routine.days.includes(dow))
        .map((routine) => ({ bot, routine })),
    )
    .sort((a, b) => {
      const byStart = routineStartMinutes(a.routine.time) - routineStartMinutes(b.routine.time);
      if (byStart !== 0) return byStart;
      return a.bot.name.localeCompare(b.bot.name) || a.routine.title.localeCompare(b.routine.title);
    });
}
