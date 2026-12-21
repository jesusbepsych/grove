import { createServerFn } from "@tanstack/react-start";
import type { GEvent } from "./types";
import {
  asRecord,
  parseGoogleEvents,
  text,
  type GoogleCalendarInfo,
} from "./google-calendar";

export type { GoogleCalendarInfo };

type CalendarFailure = {
  ok: false;
  events: GEvent[];
  calendars: GoogleCalendarInfo[];
  pending: boolean;
  loginRequired: boolean;
  loginUrl?: string;
  errorKind?: string;
  errorMessage?: string;
};

export type CalendarSyncResult =
  | {
      ok: true;
      events: GEvent[];
      calendars: GoogleCalendarInfo[];
      selectedCalendarIds: string[];
      pending: false;
      loginRequired: false;
    }
  | CalendarFailure;

export type CalendarListResult =
  | {
      ok: true;
      calendars: GoogleCalendarInfo[];
      pending: false;
      loginRequired: false;
    }
  | Omit<CalendarFailure, "events">;

/** Kept for existing tests and any leftover search callers. */
export function parseCalendarEvents(data: unknown): GEvent[] {
  return parseGoogleEvents(data);
}

function readRange(input: unknown): { timeMin: string; timeMax: string; selectedCalendarIds: string[] | null } {
  const record = asRecord(input);
  const timeMin = text(record?.timeMin);
  const timeMax = text(record?.timeMax);
  if (!timeMin || !timeMax) throw new Error("Invalid calendar range");
  const raw = record?.selectedCalendarIds;
  const selectedCalendarIds = Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === "string" && item.length > 0)
    : null;
  return { timeMin, timeMax, selectedCalendarIds };
}

function failure(result: {
  pending: boolean;
  loginRequired: boolean;
  loginUrl?: string;
  errorKind: string;
  errorMessage: string;
}): CalendarFailure {
  return {
    ok: false,
    events: [],
    calendars: [],
    pending: result.pending,
    loginRequired: result.loginRequired,
    loginUrl: result.loginUrl,
    errorKind: result.errorKind,
    errorMessage: result.errorMessage,
  };
}

export const listGoogleCalendars = createServerFn({ method: "POST" }).handler(
  async (): Promise<CalendarListResult> => {
    const { listViewerCalendars } = await import("./google-calendar.server");
    const result = await listViewerCalendars();
    if (!result.ok) {
      return {
        ok: false,
        calendars: [],
        pending: result.pending,
        loginRequired: result.loginRequired,
        loginUrl: result.loginUrl,
        errorKind: result.errorKind,
        errorMessage: result.errorMessage,
      };
    }
    return { ok: true, calendars: result.calendars, pending: false, loginRequired: false };
  },
);

export const syncGoogleCalendar = createServerFn({ method: "POST" })
  .validator(readRange)
  .handler(async ({ data }): Promise<CalendarSyncResult> => {
    const { syncViewerCalendar } = await import("./google-calendar.server");
    const result = await syncViewerCalendar(data);
    if (!result.ok) return failure(result);
    return {
      ok: true,
      events: result.events,
      calendars: result.calendars,
      selectedCalendarIds: result.selectedCalendarIds,
      pending: false,
      loginRequired: false,
    };
  });

/** Previous name used by the calendar shell; now syncs the visible window. */
export const searchCalendar = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const range = readRange(input);
    const query = text(asRecord(input)?.query);
    return { ...range, query };
  })
  .handler(async ({ data }): Promise<CalendarSyncResult> => {
    const { syncViewerCalendar } = await import("./google-calendar.server");
    const result = await syncViewerCalendar({
      timeMin: data.timeMin,
      timeMax: data.timeMax,
      selectedCalendarIds: data.selectedCalendarIds,
    });
    if (!result.ok) return failure(result);
    return {
      ok: true,
      events: result.events,
      calendars: result.calendars,
      selectedCalendarIds: result.selectedCalendarIds,
      pending: false,
      loginRequired: false,
    };
  });
