import { addCalendarDays, isDateOnly, parseGoogleEventColorId } from "./google-calendar.ts";

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SyncCalendarInput = {
  id: string;
  summary: string;
  primary?: boolean;
  color?: string;
  selected?: boolean;
};

export type SyncEventInput = {
  id?: string;
  googleEventId?: string;
  calendarId: string;
  title: string;
  description?: string;
  location?: string;
  allDay: boolean;
  start: string;
  end: string;
  status?: string;
  colorId?: string;
};

export type AckMutation = {
  id: string;
  status: "applied" | "failed";
  googleEventId?: string;
  error?: string;
};

export type SyncPush = {
  syncedAt: string;
  windowStart: string;
  windowEnd: string;
  calendars: SyncCalendarInput[];
  events: SyncEventInput[];
  ackMutations: AckMutation[];
};

export function civilDate(value: string): string | null {
  const day = value.slice(0, 10);
  return CIVIL_DATE.test(day) ? day : null;
}

function isRealCivilDate(value: string): boolean {
  if (!CIVIL_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map((part) => Number(part));
  const utc = new Date(Date.UTC(year || 1970, (month || 1) - 1, day || 1));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === (month || 1) - 1 && utc.getUTCDate() === day;
}

function trimmedTime(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Require non-empty start/end times before a create or update is queued.
 * Timed events need parseable timestamps; all-day events need YYYY-MM-DD dates.
 */
export function requireMutationTimes(
  allDay: boolean,
  start: unknown,
  end: unknown,
): { start: string; end: string } {
  const startText = trimmedTime(start);
  const endText = trimmedTime(end);
  if (!startText || !endText) throw new Error("Start and end times are required.");
  if (allDay) {
    if (!isRealCivilDate(startText) || !isRealCivilDate(endText)) {
      throw new Error("All-day events need YYYY-MM-DD start and end dates.");
    }
  } else if (!Number.isFinite(Date.parse(startText)) || !Number.isFinite(Date.parse(endText))) {
    throw new Error("Timed events need valid start and end timestamps.");
  }
  return { start: startText, end: endText };
}

/** Keep an all-day exclusive end on the civil calendar, with no timezone shift. */
export function normalizeAllDayRange(start: string, end: string): { startDate: string; endDate: string } | null {
  const startDate = civilDate(start);
  if (!startDate) return null;
  let endDate = civilDate(end) ?? addCalendarDays(startDate, 1);
  if (endDate <= startDate) endDate = addCalendarDays(startDate, 1);
  return { startDate, endDate };
}

export function eventOverlapsWindow(
  event: { allDay: boolean; startDate: string | null; endDate: string | null; startAt: string | null; endAt: string | null },
  windowStart: string,
  windowEnd: string,
): boolean {
  if (event.allDay) {
    const start = event.startDate ?? "";
    const end = event.endDate ?? start;
    const windowStartDay = windowStart.slice(0, 10);
    const windowEndDay = windowEnd.slice(0, 10);
    if (!isDateOnly(start) || !isDateOnly(windowStartDay) || !isDateOnly(windowEndDay)) return false;
    return start < windowEndDay && end > windowStartDay;
  }
  const start = event.startAt ? Date.parse(event.startAt) : Number.NaN;
  const end = event.endAt ? Date.parse(event.endAt) : start;
  const from = Date.parse(windowStart);
  const to = Date.parse(windowEnd);
  if (![start, end, from, to].every(Number.isFinite)) return false;
  return start < to && end > from;
}

export function readSyncPush(input: unknown): SyncPush {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Sync body must be an object.");
  }
  const body = input as Record<string, unknown>;
  const syncedAt = text(body.syncedAt);
  const windowStart = text(body.windowStart);
  const windowEnd = text(body.windowEnd);
  if (!syncedAt || !windowStart || !windowEnd) {
    throw new Error("syncedAt, windowStart, and windowEnd are required.");
  }
  const calendars = Array.isArray(body.calendars) ? body.calendars.map(readCalendar) : [];
  const events = Array.isArray(body.events) ? body.events.map(readEvent) : [];
  const ackMutations = Array.isArray(body.ackMutations) ? body.ackMutations.map(readAck) : [];
  if (calendars.length > 250 || events.length > 2000 || ackMutations.length > 500) {
    throw new Error("Sync payload is too large.");
  }
  return { syncedAt, windowStart, windowEnd, calendars, events, ackMutations };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readCalendar(value: unknown): SyncCalendarInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid calendar.");
  const row = value as Record<string, unknown>;
  const id = text(row.id);
  const summary = text(row.summary) || id;
  if (!id) throw new Error("Calendar id is required.");
  return {
    id,
    summary,
    primary: row.primary === true,
    color: text(row.color) || undefined,
    selected: row.selected === false ? false : true,
  };
}

function readEvent(value: unknown): SyncEventInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid event.");
  const row = value as Record<string, unknown>;
  const calendarId = text(row.calendarId) || text(row.calendar_id);
  const title = text(row.title) || text(row.summary);
  const googleEventId = text(row.googleEventId) || text(row.google_event_id) || text(row.id);
  const allDay = row.allDay === true || row.all_day === true;
  const start = text(row.start) || text(row.startDate) || text(row.start_date);
  const end = text(row.end) || text(row.endDate) || text(row.end_date) || start;
  if (!calendarId || !title || !googleEventId || !start) throw new Error("Event is missing required fields.");
  if (allDay && !normalizeAllDayRange(start, end)) throw new Error("All-day event needs a civil date.");
  const colorId = parseGoogleEventColorId(row.colorId ?? row.color_id);
  return {
    googleEventId,
    calendarId,
    title,
    description: text(row.description) || undefined,
    location: text(row.location) || undefined,
    allDay,
    start,
    end,
    status: text(row.status) || "confirmed",
    colorId: colorId || undefined,
  };
}

function readAck(value: unknown): AckMutation {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid mutation ack.");
  const row = value as Record<string, unknown>;
  const id = text(row.id);
  const status = text(row.status);
  if (!id || (status !== "applied" && status !== "failed")) throw new Error("Mutation ack needs id and status.");
  return {
    id,
    status,
    googleEventId: text(row.googleEventId) || text(row.google_event_id) || undefined,
    error: text(row.error) || undefined,
  };
}
