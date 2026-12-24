import { withSampleBots } from "./model.ts";
import type { Bot, GEvent, Jot, Routine } from "./types.ts";

export type CalendarSearchRoutineHit = {
  bot: Bot;
  routine: Routine;
};

export type CalendarSearchResults = {
  jots: Jot[];
  routines: CalendarSearchRoutineHit[];
  events: GEvent[];
};

export const EMPTY_CALENDAR_SEARCH: CalendarSearchResults = {
  jots: [],
  routines: [],
  events: [],
};

/** Live calendar search across jots, routines, and events. */
export function searchCalendarItems(options: {
  query: string;
  now: Date;
  jots: Jot[];
  bots: Bot[];
  events: GEvent[];
  showSampleRunning: boolean;
  botsSource: "sample" | "live";
}): CalendarSearchResults {
  const needle = options.query.trim().toLowerCase();
  if (!needle) return EMPTY_CALENDAR_SEARCH;
  const bots = withSampleBots(
    options.bots,
    options.showSampleRunning && options.botsSource !== "live",
    options.now,
  );
  return {
    jots: options.jots.filter((jot) => jot.title.toLowerCase().includes(needle)).slice(0, 6),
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
    events: options.events
      .filter((event) => event.title.toLowerCase().includes(needle))
      .slice(0, 6),
  };
}

export function calendarSearchHasHits(results: CalendarSearchResults): boolean {
  return results.jots.length > 0 || results.routines.length > 0 || results.events.length > 0;
}
