import { createServerFn } from "@tanstack/react-start";
import { classifyCallToolError } from "@/lib/app-data/errors";
import type { GEvent } from "./types";

type CalendarResult = {
  ok: boolean;
  events: GEvent[];
  pending: boolean;
  loginRequired: boolean;
  loginUrl?: string;
  errorKind?: string;
  errorMessage?: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function firstArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = asRecord(value);
  if (!record) return [];
  for (const key of ["events", "items", "results", "data"]) {
    const nested = record[key];
    if (Array.isArray(nested)) return nested;
    const deeper = firstArray(nested);
    if (deeper.length) return deeper;
  }
  return [];
}

const GOOGLE_EVENT_COLORS: Record<string, string> = {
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

function googleColor(record: Record<string, unknown>): string | undefined {
  const raw = record.colorId ?? record.color_id;
  const id = typeof raw === "number" ? String(raw) : text(raw);
  if (id && GOOGLE_EVENT_COLORS[id]) return GOOGLE_EVENT_COLORS[id];
  const background = text(record.backgroundColor) || text(record.background_color);
  return /^#[0-9a-fA-F]{6}$/.test(background) ? background.toLowerCase() : undefined;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function when(value: unknown, fallback: string): { iso: string; allDay: boolean } {
  if (typeof value === "string" && value) {
    return { iso: value, allDay: /^\d{4}-\d{2}-\d{2}$/.test(value) };
  }
  const record = asRecord(value);
  if (!record) return { iso: fallback, allDay: false };
  if (typeof record.date === "string") return { iso: record.date, allDay: true };
  if (typeof record.dateTime === "string") return { iso: record.dateTime, allDay: false };
  if (typeof record.start === "string") return when(record.start, fallback);
  return { iso: fallback, allDay: false };
}

export function parseCalendarEvents(data: unknown): GEvent[] {
  return firstArray(data).flatMap((item, index) => {
    const record = asRecord(item);
    if (!record) return [];
    const title = text(record.summary) || text(record.title) || text(record.name);
    if (!title) return [];
    const start = when(record.start, "");
    if (!start.iso) return [];
    const end = when(record.end, start.iso);
    const location = text(record.location) || undefined;
    const id = text(record.id) || `${title}-${start.iso}-${index}`;
    return [
      {
        id,
        title,
        start: start.iso,
        end: end.iso,
        allDay: start.allDay,
        location,
        color: googleColor(record),
      },
    ];
  });
}

export const searchCalendar = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const timeMin = text(record?.timeMin);
    const timeMax = text(record?.timeMax);
    const query = text(record?.query);
    if (!timeMin || !timeMax) throw new Error("Invalid calendar range");
    return { timeMin, timeMax, query };
  })
  .handler(async ({ data }): Promise<CalendarResult> => {
    const { callTool, ConnectorType, GoogleCalendarTools } = await import(
      "@/lib/app-data/client.server"
    );
    const result = await callTool(
      GoogleCalendarTools.search,
      {
        query: data.query,
        time_min: data.timeMin,
        time_max: data.timeMax,
        max_results: 50,
      },
      { connectorType: ConnectorType.GoogleCalendar },
    );
    if (!result.ok) {
      const classified = classifyCallToolError(result);
      return {
        ok: false,
        events: [],
        pending: result.pending === true,
        loginRequired: result.loginRequired === true,
        loginUrl: result.loginUrl,
        errorKind: classified?.kind ?? "error",
        errorMessage: classified?.message ?? "Couldn't load Google Calendar.",
      };
    }
    return {
      ok: true,
      events: parseCalendarEvents(result.data),
      pending: false,
      loginRequired: false,
    };
  });
