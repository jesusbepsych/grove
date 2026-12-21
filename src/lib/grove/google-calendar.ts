import { addDays, parseISO, startOfDay } from "date-fns";
import type { GEvent } from "./types.ts";

export type GoogleCalendarInfo = {
  id: string;
  summary: string;
  color?: string;
  primary: boolean;
  timeZone?: string;
  selected: boolean;
};

export type CalendarSyncMode = "live" | "sample";

export const GOOGLE_EVENT_COLORS: Record<string, string> = {
  "1": "#a4bdfc",
  "2": "#7ae7bf",
  "3": "#dbadff",
  "4": "#ff887c",
  "5": "#fbd75b",
  "6": "#ffb878",
  "7": "#46d6db",
  "8": "#e1e1e1",
  "9": "#5484ed",
  "10": "#51b749",
  "11": "#dc2127",
};

export const GOOGLE_EVENT_COLOR_NAMES: Record<string, string> = {
  "1": "Lavender",
  "2": "Sage",
  "3": "Grape",
  "4": "Flamingo",
  "5": "Banana",
  "6": "Tangerine",
  "7": "Peacock",
  "8": "Graphite",
  "9": "Blueberry",
  "10": "Basil",
  "11": "Tomato",
};

export const GOOGLE_EVENT_COLOR_IDS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"] as const;

export const DEFAULT_EVENT_COLOR = "#039be5";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function firstArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = asRecord(value);
  if (!record) return [];
  for (const key of ["calendars", "events", "items", "results", "data"]) {
    const nested = record[key];
    if (Array.isArray(nested)) return nested;
    const deeper = firstArray(nested);
    if (deeper.length) return deeper;
  }
  return [];
}

export function hexColor(value: unknown): string | undefined {
  const raw = text(value).trim();
  return HEX.test(raw) ? raw.toLowerCase() : undefined;
}

export function isGoogleEventColorId(value: string): boolean {
  return Object.hasOwn(GOOGLE_EVENT_COLORS, value);
}

/**
 * Parse a Google Calendar event color id.
 * `undefined` means the field was omitted; `null` means Default / cleared.
 * Throws when a present value is not `"1"`–`"11"`.
 */
export function parseGoogleEventColorId(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const raw = typeof value === "number" && Number.isInteger(value) ? String(value) : text(value).trim();
  if (!raw) return null;
  if (!isGoogleEventColorId(raw)) throw new Error("Event colorId must be 1 through 11.");
  return raw;
}

export function readGoogleEventColorId(value: unknown): string | undefined {
  try {
    return parseGoogleEventColorId(value) || undefined;
  } catch {
    return undefined;
  }
}

export function googleEventColor(record: Record<string, unknown>, calendarColor?: string): string | undefined {
  const raw = record.colorId ?? record.color_id;
  const id = typeof raw === "number" ? String(raw) : text(raw);
  if (id && GOOGLE_EVENT_COLORS[id]) return GOOGLE_EVENT_COLORS[id];
  return hexColor(record.backgroundColor) || hexColor(record.background_color) || calendarColor;
}

export function resolveStoredEventColor(colorId: string | null | undefined, calendarColor?: string): string {
  if (colorId && GOOGLE_EVENT_COLORS[colorId]) return GOOGLE_EVENT_COLORS[colorId];
  return hexColor(calendarColor) || DEFAULT_EVENT_COLOR;
}

/** Advance a YYYY-MM-DD civil date without constructing a local Date (no TZ shift). */
export function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  const utc = new Date(Date.UTC(year || 1970, (month || 1) - 1, (day || 1) + days));
  return utc.toISOString().slice(0, 10);
}

export function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value);
}

type When = { iso: string; allDay: boolean };

function readWhen(value: unknown, fallback: string): When {
  if (typeof value === "string" && value) {
    return { iso: value, allDay: isDateOnly(value) };
  }
  const record = asRecord(value);
  if (!record) return { iso: fallback, allDay: isDateOnly(fallback) };
  if (typeof record.date === "string" && record.date) {
    return { iso: record.date.slice(0, 10), allDay: true };
  }
  if (typeof record.dateTime === "string" && record.dateTime) {
    return { iso: record.dateTime, allDay: false };
  }
  if (typeof record.date_time === "string" && record.date_time) {
    return { iso: record.date_time, allDay: false };
  }
  if (typeof record.start === "string") return readWhen(record.start, fallback);
  return { iso: fallback, allDay: isDateOnly(fallback) };
}

function eventStatus(record: Record<string, unknown>): string {
  return text(record.status).toLowerCase();
}

function eventLink(record: Record<string, unknown>): string | undefined {
  const link = text(record.htmlLink) || text(record.html_link) || text(record.hangoutLink) || text(record.hangout_link);
  return link || undefined;
}

function calendarIdOf(record: Record<string, unknown>, fallback?: string): string | undefined {
  const nested = asRecord(record.organizer);
  return (
    text(record.calendarId) ||
    text(record.calendar_id) ||
    text(nested?.email) ||
    fallback ||
    undefined
  );
}

/**
 * Map one Google Calendar event into Grove's GEvent.
 * All-day `end.date` is exclusive; we keep that exclusive bound so a one-day
 * event on the 21st is start=21 / end=22 and never shifts across timezones.
 */
export function mapGoogleEvent(
  item: unknown,
  index: number,
  calendar?: Pick<GoogleCalendarInfo, "id" | "color">,
): GEvent | null {
  const record = asRecord(item);
  if (!record) return null;
  if (eventStatus(record) === "cancelled") return null;
  const title = text(record.summary) || text(record.title) || text(record.name);
  if (!title) return null;
  const start = readWhen(record.start, "");
  if (!start.iso) return null;
  const end = readWhen(record.end, start.iso);
  const allDay = start.allDay || end.allDay || isDateOnly(start.iso);
  const startIso = allDay ? start.iso.slice(0, 10) : start.iso;
  let endIso = allDay ? (end.iso || startIso).slice(0, 10) : end.iso || start.iso;
  if (allDay) {
    if (!isDateOnly(endIso) || endIso <= startIso) endIso = addCalendarDays(startIso, 1);
  }
  const location = text(record.location) || undefined;
  const id = text(record.id) || `${title}-${startIso}-${index}`;
  const calendarId = calendarIdOf(record, calendar?.id);
  return {
    id: calendarId ? `${calendarId}:${id}` : id,
    title,
    start: startIso,
    end: endIso,
    allDay,
    location,
    link: eventLink(record),
    color: googleEventColor(record, calendar?.color),
    colorId: readGoogleEventColorId(record.colorId ?? record.color_id),
    calendarId,
    status: eventStatus(record) || undefined,
  };
}

export function parseGoogleEvents(
  data: unknown,
  calendar?: Pick<GoogleCalendarInfo, "id" | "color">,
): GEvent[] {
  return firstArray(data).flatMap((item, index) => {
    const mapped = mapGoogleEvent(item, index, calendar);
    return mapped ? [mapped] : [];
  });
}

export function parseGoogleCalendars(data: unknown): GoogleCalendarInfo[] {
  return firstArray(data).flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const id = text(record.id);
    if (!id) return [];
    const summary = text(record.summary) || text(record.summaryOverride) || text(record.summary_override) || id;
    const color =
      hexColor(record.backgroundColor) ||
      hexColor(record.background_color) ||
      GOOGLE_EVENT_COLORS[text(record.colorId) || text(record.color_id)];
    const selectedRaw = record.selected;
    return [
      {
        id,
        summary,
        color,
        primary: record.primary === true,
        timeZone: text(record.timeZone) || text(record.time_zone) || undefined,
        selected: selectedRaw === false ? false : true,
      },
    ];
  });
}

export function nextPageToken(data: unknown): string | undefined {
  const record = asRecord(data);
  if (!record) return undefined;
  const token = text(record.nextPageToken) || text(record.next_page_token);
  return token || undefined;
}

export function filterEventsByCalendars(events: GEvent[], selectedIds: string[] | null): GEvent[] {
  if (selectedIds === null) return events;
  if (selectedIds.length === 0) return [];
  const allowed = new Set(selectedIds);
  return events.filter((event) => !event.calendarId || allowed.has(event.calendarId));
}

export function defaultSelectedCalendarIds(calendars: GoogleCalendarInfo[]): string[] {
  const selected = calendars.filter((calendar) => calendar.selected).map((calendar) => calendar.id);
  if (selected.length) return selected;
  const primary = calendars.find((calendar) => calendar.primary);
  if (primary) return [primary.id];
  return calendars.map((calendar) => calendar.id);
}

export function resolveSelectedCalendarIds(
  calendars: GoogleCalendarInfo[],
  stored: string[] | null,
): string[] {
  if (stored === null) return defaultSelectedCalendarIds(calendars);
  const known = new Set(calendars.map((calendar) => calendar.id));
  return stored.filter((id) => known.has(id));
}

export function sortEventsByStart(events: GEvent[]): GEvent[] {
  return [...events].sort((a, b) => {
    if (a.start !== b.start) return a.start < b.start ? -1 : 1;
    return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}

export function dedupeEvents(events: GEvent[]): GEvent[] {
  const seen = new Set<string>();
  const unique: GEvent[] = [];
  for (const event of events) {
    const key = `${event.calendarId ?? ""}:${event.id}:${event.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(event);
  }
  return unique;
}

/** Local civil date + minutes for a timed event, using the runtime timezone. */
export function timedEventLocal(event: GEvent): { date: string; startMinutes: number; endMinutes: number } | null {
  if (event.allDay) return null;
  const start = parseISO(event.start);
  const end = parseISO(event.end);
  if (Number.isNaN(start.getTime())) return null;
  const date = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  const startMinutes = start.getHours() * 60 + start.getMinutes();
  const endMinutes = Number.isNaN(end.getTime())
    ? startMinutes
    : Math.max(startMinutes, (end.getTime() - startOfDay(start).getTime()) / 60000);
  return { date, startMinutes, endMinutes };
}

export function eventOccursOnDay(event: GEvent, key: string): boolean {
  if (event.allDay) {
    const start = event.start.slice(0, 10);
    let end = event.end.slice(0, 10);
    if (!isDateOnly(start)) return false;
    if (!isDateOnly(end) || end <= start) end = addCalendarDays(start, 1);
    return key >= start && key < end;
  }
  const start = parseISO(event.start);
  const end = parseISO(event.end);
  if (Number.isNaN(start.getTime())) return false;
  const dayStart = parseISO(key);
  if (Number.isNaN(dayStart.getTime())) return false;
  const dayEnd = addDays(startOfDay(dayStart), 1);
  const endAt = Number.isNaN(end.getTime()) ? start : end;
  return start < dayEnd && endAt > startOfDay(dayStart);
}

export function resolveDisplayedEvents(input: {
  mode: CalendarSyncMode;
  remote: string;
  remoteEvents: GEvent[];
  showSample: boolean;
  sample: GEvent[];
}): GEvent[] {
  if (input.mode === "live" && input.remote === "google") return input.remoteEvents;
  if (input.showSample) return input.sample;
  return [];
}

export function isStaticPagesRuntime(baseUrl = typeof import.meta !== "undefined" ? import.meta.env?.BASE_URL : "/"): boolean {
  return Boolean(baseUrl && baseUrl !== "/");
}
