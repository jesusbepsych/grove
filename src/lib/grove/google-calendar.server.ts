import { classifyCallToolError, type CallToolErrorKind } from "@/lib/app-data/errors";
import type { CallToolResult } from "@/lib/app-data/types";
import type { GEvent } from "./types.ts";
import {
  dedupeEvents,
  nextPageToken,
  parseGoogleCalendars,
  parseGoogleEvents,
  resolveSelectedCalendarIds,
  sortEventsByStart,
  type GoogleCalendarInfo,
} from "./google-calendar.ts";

export type CalendarGateFailure = {
  ok: false;
  pending: boolean;
  loginRequired: boolean;
  loginUrl?: string;
  errorKind: CallToolErrorKind | "error";
  errorMessage: string;
};

export type CalendarListSuccess = {
  ok: true;
  calendars: GoogleCalendarInfo[];
};

export type CalendarEventsSuccess = {
  ok: true;
  calendars: GoogleCalendarInfo[];
  events: GEvent[];
  selectedCalendarIds: string[];
};

const SEARCH_PAGE_SIZE = 250;
const SEARCH_PAGE_CAP = 6;

function failFrom(result: CallToolResult): CalendarGateFailure {
  const classified = classifyCallToolError(result);
  return {
    ok: false,
    pending: result.pending === true,
    loginRequired: result.loginRequired === true,
    loginUrl: result.loginUrl,
    errorKind: classified?.kind ?? "error",
    errorMessage: classified?.message ?? "Couldn't load Google Calendar.",
  };
}

async function calendarTool(toolName: string, args: Record<string, unknown>): Promise<CallToolResult> {
  const { callTool, ConnectorType } = await import("@/lib/app-data/client.server");
  return callTool(toolName, args, { connectorType: ConnectorType.GoogleCalendar });
}

export async function listViewerCalendars(): Promise<CalendarListSuccess | CalendarGateFailure> {
  const { GoogleCalendarTools } = await import("@/lib/app-data/client.server");
  const result = await calendarTool(GoogleCalendarTools.listCalendars, { max_results: 250 });
  if (!result.ok) return failFrom(result);
  return { ok: true, calendars: parseGoogleCalendars(result.data) };
}

async function searchCalendarPage(
  calendarId: string | undefined,
  timeMin: string,
  timeMax: string,
  pageToken?: string,
): Promise<CallToolResult> {
  const { GoogleCalendarTools } = await import("@/lib/app-data/client.server");
  const args: Record<string, unknown> = {
    query: "",
    time_min: timeMin,
    time_max: timeMax,
    max_results: SEARCH_PAGE_SIZE,
    single_events: true,
    order_by: "startTime",
  };
  if (calendarId) args.calendar_id = calendarId;
  if (pageToken) args.page_token = pageToken;
  return calendarTool(GoogleCalendarTools.search, args);
}

async function fetchCalendarEvents(
  calendar: GoogleCalendarInfo | undefined,
  timeMin: string,
  timeMax: string,
): Promise<{ ok: true; events: GEvent[] } | CalendarGateFailure> {
  const events: GEvent[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < SEARCH_PAGE_CAP; page += 1) {
    const result = await searchCalendarPage(calendar?.id, timeMin, timeMax, pageToken);
    if (!result.ok) return failFrom(result);
    events.push(...parseGoogleEvents(result.data, calendar));
    pageToken = nextPageToken(result.data);
    if (!pageToken) break;
  }
  return { ok: true, events };
}

/**
 * List the viewer's calendars, then fetch expanded events for the requested
 * window. Kept as the single Google read path so later Grok Bot routine
 * tracking can sit beside it without rewriting mapping or gate handling.
 */
export async function syncViewerCalendar(input: {
  timeMin: string;
  timeMax: string;
  selectedCalendarIds: string[] | null;
}): Promise<CalendarEventsSuccess | CalendarGateFailure> {
  const listed = await listViewerCalendars();
  if (!listed.ok) {
    const fallback = await fetchCalendarEvents(undefined, input.timeMin, input.timeMax);
    if (!fallback.ok) return listed;
    return {
      ok: true,
      calendars: [],
      events: sortEventsByStart(dedupeEvents(fallback.events)),
      selectedCalendarIds: input.selectedCalendarIds ?? [],
    };
  }

  const selectedIds = resolveSelectedCalendarIds(listed.calendars, input.selectedCalendarIds);
  const selected = listed.calendars.filter((calendar) => selectedIds.includes(calendar.id));
  const targets = selected.length ? selected : [];
  const collected: GEvent[] = [];

  if (targets.length === 0) {
    return {
      ok: true,
      calendars: listed.calendars,
      events: [],
      selectedCalendarIds: selectedIds,
    };
  }

  for (const calendar of targets) {
    const page = await fetchCalendarEvents(calendar, input.timeMin, input.timeMax);
    if (!page.ok) {
      const unscoped = await fetchCalendarEvents(undefined, input.timeMin, input.timeMax);
      if (!unscoped.ok) return page;
      const allowed = new Set(selectedIds);
      const filtered = unscoped.events.filter((event) => !event.calendarId || allowed.has(event.calendarId));
      return {
        ok: true,
        calendars: listed.calendars,
        events: sortEventsByStart(dedupeEvents(filtered)),
        selectedCalendarIds: selectedIds,
      };
    }
    collected.push(...page.events);
  }

  return {
    ok: true,
    calendars: listed.calendars,
    events: sortEventsByStart(dedupeEvents(collected)),
    selectedCalendarIds: selectedIds,
  };
}
