import { createServerFn } from "@tanstack/react-start";
import type { GEvent } from "./types";
import { asRecord, parseGoogleEventColorId, text, type GoogleCalendarInfo } from "./google-calendar";
import type { EventDraft, FailedMutation } from "./calendar-store.server";
import { requireMutationTimes } from "./calendar-sync";
import type { ManualSyncTriggerResult } from "./calendar-sync-trigger";

export type { GoogleCalendarInfo };

export type CalendarSyncResult = {
  ok: true;
  events: GEvent[];
  calendars: GoogleCalendarInfo[];
  selectedCalendarIds: string[];
  lastSyncedAt: string | null;
  pendingCount: number;
  failed: FailedMutation[];
  waiting: boolean;
};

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

function readDraft(input: unknown): EventDraft {
  const record = asRecord(input);
  const title = text(record?.title);
  const calendarId = text(record?.calendarId);
  if (!title || !calendarId) throw new Error("Title, calendar, and start are required.");
  const allDay = record?.allDay === true;
  const times = requireMutationTimes(allDay, record?.start, record?.end);
  return {
    title,
    calendarId,
    allDay,
    start: times.start,
    end: times.end,
    location: text(record?.location) || undefined,
    description: text(record?.description) || undefined,
    colorId: record && "colorId" in record ? (parseGoogleEventColorId(record.colorId) ?? null) : undefined,
  };
}

export const loadSyncedCalendar = createServerFn({ method: "POST" })
  .validator(readRange)
  .handler(async ({ data }): Promise<CalendarSyncResult> => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, readCalendarSnapshot } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const snapshot = await readCalendarSnapshot(userId, { timeMin: data.timeMin, timeMax: data.timeMax });
    const selected =
      data.selectedCalendarIds ??
      snapshot.calendars.filter((calendar) => calendar.selected).map((calendar) => calendar.id);
    const allowed = new Set(selected);
    const events =
      snapshot.calendars.length === 0
        ? snapshot.events
        : snapshot.events.filter((event) => !event.calendarId || allowed.has(event.calendarId));
    return {
      ok: true,
      events,
      calendars: snapshot.calendars,
      selectedCalendarIds: selected,
      lastSyncedAt: snapshot.lastSyncedAt,
      pendingCount: snapshot.pendingCount,
      failed: snapshot.failed,
      waiting: !snapshot.lastSyncedAt,
    };
  });

export const saveCalendarEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const id = text(record?.id);
    return { id: id || undefined, draft: readDraft(input) };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, queueLocalMutation, readCalendarSnapshot } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const saved = await queueLocalMutation(userId, data.id ? "update" : "create", data.draft, data.id);
    const snapshot = await readCalendarSnapshot(userId);
    return { ...saved, events: snapshot.events, pendingCount: snapshot.pendingCount };
  });

export const deleteCalendarEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const id = text(record?.id);
    const calendarId = text(record?.calendarId);
    if (!id || !calendarId) throw new Error("Event id and calendar are required.");
    return {
      id,
      calendarId,
      title: text(record?.title) || "Event",
      allDay: record?.allDay === true,
      start: text(record?.start),
      end: text(record?.end),
    };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, queueLocalMutation } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    return queueLocalMutation(
      userId,
      "delete",
      {
        title: data.title,
        calendarId: data.calendarId,
        allDay: data.allDay,
        start: data.start,
        end: data.end,
      },
      data.id,
    );
  });

export const setSyncedCalendarSelected = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const calendarId = text(record?.calendarId);
    if (!calendarId) throw new Error("Calendar id is required.");
    return { calendarId, selected: record?.selected === true };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, setCalendarSelected } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    await setCalendarSelected(userId, data.calendarId, data.selected);
    return { ok: true };
  });

export const retryCalendarMutation = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = text(asRecord(input)?.id);
    if (!id) throw new Error("Mutation id is required.");
    return { id };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, retryFailedMutation } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    await retryFailedMutation(userId, data.id);
    return { ok: true };
  });

export const dismissCalendarMutation = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = text(asRecord(input)?.id);
    if (!id) throw new Error("Mutation id is required.");
    return { id };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner, dismissFailedMutation } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    await dismissFailedMutation(userId, data.id);
    return { ok: true };
  });

/** Ask the signed-in viewer's routine to pull Google Calendar now. */
export const triggerManualCalendarSync = createServerFn({ method: "POST" }).handler(
  async (): Promise<ManualSyncTriggerResult> => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    await requireCalendarViewer();
    const { triggerGroveSyncWebhook } = await import("./calendar-sync-trigger.server");
    return triggerGroveSyncWebhook();
  },
);

/** Kept so older imports still resolve; live sync now reads Postgres. */
export const syncGoogleCalendar = loadSyncedCalendar;
export const listGoogleCalendars = loadSyncedCalendar;
export const searchCalendar = loadSyncedCalendar;
