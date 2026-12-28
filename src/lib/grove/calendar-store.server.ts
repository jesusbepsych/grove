import type { Sql } from "../db.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setCalendarSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

const PENDING_OWNER = "pending";

export async function claimCalendarOwner(userId: string): Promise<string> {
  const sql = await db();
  const owners = await sql.query<{ user_id: string }>("select user_id from calendar_owner limit 1");
  if (owners[0] && owners[0].user_id !== userId) throw new Error("Unauthorized");
  if (!owners[0]) {
    await sql.query("insert into calendar_owner (user_id) values ($1) on conflict (user_id) do nothing", [userId]);
  }
  await sql.query("update calendars set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update calendar_events set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update calendar_outbox set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update calendar_sync_state set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  return userId;
}

async function routineOwnerId(): Promise<string> {
  const sql = await db();
  const owners = await sql.query<{ user_id: string }>("select user_id from calendar_owner limit 1");
  return owners[0]?.user_id ?? PENDING_OWNER;
}
import {
  GOOGLE_EVENT_COLORS,
  parseGoogleEventColorId,
  resolveStoredEventColor,
  type GoogleCalendarInfo,
} from "./google-calendar.ts";
import {
  eventOverlapsWindow,
  normalizeAllDayRange,
  requireMutationTimes,
  type AckMutation,
  type SyncEventInput,
  type SyncPush,
} from "./calendar-sync.ts";
import type { GEvent } from "./types.ts";

export type PendingMutation = {
  id: string;
  action: "create" | "update" | "delete";
  calendarId: string;
  googleEventId: string | null;
  localEventId: string | null;
  payload: {
    title: string;
    calendarId: string;
    allDay: boolean;
    start: string;
    end: string;
    startTime: string;
    endTime: string;
    location: string;
    description: string;
    colorId?: string | null;
  };
};

export type FailedMutation = PendingMutation & { error: string };

export type CalendarSnapshot = {
  lastSyncedAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  calendars: GoogleCalendarInfo[];
  events: GEvent[];
  pendingCount: number;
  failed: FailedMutation[];
};

type EventRow = {
  id: string;
  google_event_id: string | null;
  calendar_id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_at: string | Date | null;
  end_at: string | Date | null;
  all_day: boolean;
  start_date: string | null;
  end_date: string | null;
  status: string;
  pending_mutation_id: string | null;
  color_id: string | null;
};

const EVENT_COLUMNS =
  "id, google_event_id, calendar_id, title, description, location, start_at, end_at, all_day, start_date, end_date, status, pending_mutation_id, color_id";

function iso(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function storedColorId(value: string | null | undefined): string | undefined {
  return value && GOOGLE_EVENT_COLORS[value] ? value : undefined;
}

function rowToEvent(row: EventRow, calendarColor?: string): GEvent {
  const allDay = row.all_day === true;
  const start = allDay ? (row.start_date ?? "") : (iso(row.start_at) ?? "");
  const end = allDay ? (row.end_date ?? start) : (iso(row.end_at) ?? start);
  const colorId = storedColorId(row.color_id);
  return {
    id: row.id,
    title: row.title,
    start,
    end,
    allDay,
    location: row.location ?? undefined,
    description: row.description ?? undefined,
    color: resolveStoredEventColor(colorId, calendarColor),
    colorId,
    calendarId: row.calendar_id,
    status: row.status,
    pendingSync: Boolean(row.pending_mutation_id),
  };
}

function draftColorId(draft: EventDraft, existing?: EventRow): string | null {
  if (draft.colorId === undefined) return existing?.color_id ?? null;
  return parseGoogleEventColorId(draft.colorId) ?? null;
}

function trimmedTitle(title: string): string {
  return title.trim();
}

function eventTimes(row: EventRow): { start: string; end: string; allDay: boolean } {
  const allDay = row.all_day === true;
  const start = allDay ? (row.start_date ?? "") : (iso(row.start_at) ?? "");
  const end = allDay ? (row.end_date ?? start) : (iso(row.end_at) ?? start);
  return { start, end, allDay };
}

function colorWasAssigned(colorId: string | null): boolean {
  return Boolean(colorId && GOOGLE_EVENT_COLORS[colorId]);
}

function shouldPropagateTitleColor(
  action: "create" | "update" | "delete",
  draft: EventDraft,
  existing: EventRow | undefined,
  nextColorId: string | null,
): boolean {
  if (!trimmedTitle(draft.title)) return false;
  if (action === "create") return colorWasAssigned(nextColorId);
  if (action !== "update" || draft.colorId === undefined) return false;
  return (existing?.color_id ?? null) !== nextColorId;
}

async function lookupTitleColorId(userId: string, title: string, excludeEventId?: string): Promise<string | null> {
  const normalized = trimmedTitle(title);
  if (!normalized) return null;
  const sql = await db();
  const rows = await sql.query<{ color_id: string }>(
    `select color_id from calendar_events
     where user_id = $1
       and status <> 'cancelled'
       and color_id is not null
       and lower(trim(title)) = lower(trim($2))
       and ($3::text is null or id <> $3)
     order by updated_at desc
     limit 1`,
    [userId, normalized, excludeEventId ?? null],
  );
  return storedColorId(rows[0]?.color_id) ?? null;
}

async function resolveSyncedColorId(userId: string, id: string, event: SyncEventInput): Promise<string | null> {
  if (event.colorId) return event.colorId;
  const sql = await db();
  const existing = await sql.query<{ color_id: string | null }>(
    "select color_id from calendar_events where id = $1 and user_id = $2",
    [id, userId],
  );
  if (existing[0]?.color_id) return existing[0].color_id;
  return lookupTitleColorId(userId, event.title, id);
}

async function inheritMissingTitleColors(userId: string): Promise<void> {
  const sql = await db();
  const rows = await sql.query<{ id: string; title: string }>(
    `select id, title from calendar_events
     where user_id = $1 and status <> 'cancelled' and color_id is null and trim(title) <> ''`,
    [userId],
  );
  for (const row of rows) {
    const inherited = await lookupTitleColorId(userId, row.title, row.id);
    if (!inherited) continue;
    await sql.query(
      "update calendar_events set color_id = $3, updated_at = now() where id = $1 and user_id = $2 and color_id is null",
      [row.id, userId, inherited],
    );
  }
}

function mutationPayload(fields: {
  title: string;
  calendarId: string;
  allDay: boolean;
  start: string;
  end: string;
  location: string;
  description: string;
  colorId?: string | null;
}): PendingMutation["payload"] {
  const payload: PendingMutation["payload"] = {
    title: fields.title,
    calendarId: fields.calendarId,
    allDay: fields.allDay,
    start: fields.start,
    end: fields.end,
    startTime: fields.start,
    endTime: fields.end,
    location: fields.location,
    description: fields.description,
  };
  if (fields.colorId !== undefined) payload.colorId = fields.colorId;
  return payload;
}

function mutationPayloadFromRow(row: EventRow, colorId: string | null): PendingMutation["payload"] {
  const times = eventTimes(row);
  return mutationPayload({
    title: row.title,
    calendarId: row.calendar_id,
    allDay: times.allDay,
    start: times.start,
    end: times.end,
    location: row.location ?? "",
    description: row.description ?? "",
    colorId,
  });
}

async function queueColorWriteBack(userId: string, row: EventRow, colorId: string | null): Promise<void> {
  if (!row.google_event_id) return;
  const sql = await db();
  const pending = await sql.query<{
    id: string;
    action: PendingMutation["action"];
    payload_json: string;
  }>(
    "select id, action, payload_json from calendar_outbox where user_id = $1 and local_event_id = $2 and status = 'pending' order by created_at asc",
    [userId, row.id],
  );
  if (pending.some((item) => item.action === "delete")) return;
  if (pending.length > 0) {
    for (const item of pending) {
      if (item.action === "delete") continue;
      const payload = parsePayload(item.payload_json);
      payload.colorId = colorId;
      await sql.query("update calendar_outbox set payload_json = $3, updated_at = now() where id = $1 and user_id = $2", [
        item.id,
        userId,
        JSON.stringify(payload),
      ]);
    }
    const pendingId = pending.find((item) => item.action !== "delete")?.id ?? pending[0]?.id;
    if (pendingId) {
      await sql.query(
        "update calendar_events set pending_mutation_id = coalesce(pending_mutation_id, $3), updated_at = now() where id = $1 and user_id = $2",
        [row.id, userId, pendingId],
      );
    }
    return;
  }

  const mutationId = crypto.randomUUID();
  await sql.query(
    `insert into calendar_outbox (id, user_id, action, calendar_id, google_event_id, local_event_id, payload_json, status, created_at, updated_at)
     values ($1,$2,'update',$3,$4,$5,$6,'pending',now(),now())`,
    [mutationId, userId, row.calendar_id, row.google_event_id, row.id, JSON.stringify(mutationPayloadFromRow(row, colorId))],
  );
  await sql.query("update calendar_events set pending_mutation_id = $3, updated_at = now() where id = $1 and user_id = $2", [
    row.id,
    userId,
    mutationId,
  ]);
}

async function propagateTitleColor(
  userId: string,
  title: string,
  colorId: string | null,
  sourceEventId: string,
): Promise<void> {
  const normalized = trimmedTitle(title);
  if (!normalized) return;
  const sql = await db();
  const matches = await sql.query<EventRow>(
    `select ${EVENT_COLUMNS} from calendar_events
     where user_id = $1
       and status <> 'cancelled'
       and id <> $2
       and lower(trim(title)) = lower(trim($3))
       and color_id is distinct from $4`,
    [userId, sourceEventId, normalized, colorId],
  );
  for (const row of matches) {
    await sql.query("update calendar_events set color_id = $3, updated_at = now() where id = $1 and user_id = $2", [
      row.id,
      userId,
      colorId,
    ]);
    await queueColorWriteBack(userId, { ...row, color_id: colorId }, colorId);
  }
}

export async function readCalendarSnapshot(
  userId: string,
  range?: { timeMin: string; timeMax: string },
): Promise<CalendarSnapshot> {
  const sql = await db();
  const state = await sql.query<{
    last_synced_at: string | Date | null;
    last_status: string | null;
    last_error: string | null;
  }>("select last_synced_at, last_status, last_error from calendar_sync_state where id = 1 and user_id = $1", [userId]);
  const calendars = await sql.query<{
    id: string;
    summary: string;
    is_primary: boolean;
    color: string | null;
    selected: boolean;
  }>("select id, summary, is_primary, color, selected from calendars where user_id = $1 order by is_primary desc, summary asc", [userId]);
  const colors = new Map(calendars.map((calendar) => [calendar.id, calendar.color ?? undefined]));
  const rows = await sql.query<EventRow>(
    `select ${EVENT_COLUMNS} from calendar_events where user_id = $1 and status <> 'cancelled'`,
    [userId],
  );
  const events = rows
    .filter((row) => {
      if (!range) return true;
      return eventOverlapsWindow(
        {
          allDay: row.all_day === true,
          startDate: row.start_date,
          endDate: row.end_date,
          startAt: iso(row.start_at),
          endAt: iso(row.end_at),
        },
        range.timeMin,
        range.timeMax,
      );
    })
    .map((row) => rowToEvent(row, colors.get(row.calendar_id)));
  const pending = await sql.query<{ count: string | number }>(
    "select count(*)::int as count from calendar_outbox where user_id = $1 and status = 'pending'",
    [userId],
  );
  const failedRows = await sql.query<{
    id: string;
    action: PendingMutation["action"];
    calendar_id: string;
    google_event_id: string | null;
    local_event_id: string | null;
    payload_json: string;
    error_message: string | null;
  }>("select id, action, calendar_id, google_event_id, local_event_id, payload_json, error_message from calendar_outbox where user_id = $1 and status = 'failed' order by updated_at desc", [userId]);
  return {
    lastSyncedAt: iso(state[0]?.last_synced_at ?? null),
    lastStatus: state[0]?.last_status ?? null,
    lastError: state[0]?.last_error ?? null,
    calendars: calendars.map((calendar) => ({
      id: calendar.id,
      summary: calendar.summary,
      primary: calendar.is_primary === true,
      color: calendar.color ?? undefined,
      selected: calendar.selected !== false,
    })),
    events,
    pendingCount: Number(pending[0]?.count ?? 0),
    failed: failedRows.map((row) => ({
      id: row.id,
      action: row.action,
      calendarId: row.calendar_id,
      googleEventId: row.google_event_id,
      localEventId: row.local_event_id,
      payload: parsePayload(row.payload_json),
      error: row.error_message ?? "Sync failed.",
    })),
  };
}

export async function readRoutinePull(): Promise<{
  lastSyncedAt: string | null;
  calendars: GoogleCalendarInfo[];
  pendingMutations: PendingMutation[];
}> {
  const userId = await routineOwnerId();
  const snapshot = await readCalendarSnapshot(userId);
  const sql = await db();
  const rows = await sql.query<{
    id: string;
    action: PendingMutation["action"];
    calendar_id: string;
    google_event_id: string | null;
    local_event_id: string | null;
    payload_json: string;
  }>("select id, action, calendar_id, google_event_id, local_event_id, payload_json from calendar_outbox where user_id = $1 and status = 'pending' order by created_at asc", [userId]);
  return {
    lastSyncedAt: snapshot.lastSyncedAt,
    calendars: snapshot.calendars,
    pendingMutations: rows.map((row) => ({
      id: row.id,
      action: row.action,
      calendarId: row.calendar_id,
      googleEventId: row.google_event_id,
      localEventId: row.local_event_id,
      payload: parsePayload(row.payload_json),
    })),
  };
}

export async function applyRoutinePush(push: SyncPush): Promise<{ syncedCount: number; pendingMutations: PendingMutation[] }> {
  const sql = await db();
  const userId = await routineOwnerId();
  for (const ack of push.ackMutations) {
    await applyAck(userId, ack);
  }
  for (const calendar of push.calendars) {
    await sql.query(
      `insert into calendars (id, user_id, summary, is_primary, color, selected, updated_at)
       values ($1, $2, $3, $4, $5, $6, now())
       on conflict (id) do update set
         summary = excluded.summary,
         is_primary = excluded.is_primary,
         color = excluded.color,
         user_id = excluded.user_id,
         updated_at = now()
       where calendars.user_id = excluded.user_id or calendars.user_id = '' or calendars.user_id = 'pending'`,
      [calendar.id, userId, calendar.summary, calendar.primary === true, calendar.color ?? null, calendar.selected !== false],
    );
  }

  const pendingRows = await sql.query<{ local_event_id: string | null; google_event_id: string | null; calendar_id: string }>(
    "select local_event_id, google_event_id, calendar_id from calendar_outbox where user_id = $1 and status = 'pending'",
    [userId],
  );
  const pendingLocal = new Set(pendingRows.map((row) => row.local_event_id).filter(Boolean));
  const pendingGoogle = new Set(
    pendingRows.map((row) => `${row.calendar_id}:${row.google_event_id ?? ""}`).filter((key) => !key.endsWith(":")),
  );

  let syncedCount = 0;
  const seen = new Set<string>();
  for (const event of push.events) {
    if ((event.status ?? "").toLowerCase() === "cancelled") continue;
    const googleId = event.googleEventId ?? "";
    seen.add(`${event.calendarId}:${googleId}`);
    if (pendingGoogle.has(`${event.calendarId}:${googleId}`)) continue;
    const existing = await sql.query<{ id: string; pending_mutation_id: string | null }>(
      "select id, pending_mutation_id from calendar_events where user_id = $1 and calendar_id = $2 and google_event_id = $3",
      [userId, event.calendarId, googleId],
    );
    if (existing[0]?.pending_mutation_id || (existing[0] && pendingLocal.has(existing[0].id))) continue;
    await upsertSyncedEvent(userId, existing[0]?.id ?? `${userId}:gcal:${event.calendarId}:${googleId}`, event, push.syncedAt);
    syncedCount += 1;
  }
  await inheritMissingTitleColors(userId);

  const current = await sql.query<EventRow>(
    `select ${EVENT_COLUMNS} from calendar_events where user_id = $1 and google_event_id is not null and status <> 'cancelled'`,
    [userId],
  );
  for (const row of current) {
    if (row.pending_mutation_id || pendingLocal.has(row.id)) continue;
    if (!eventOverlapsWindow(
      {
        allDay: row.all_day === true,
        startDate: row.start_date,
        endDate: row.end_date,
        startAt: iso(row.start_at),
        endAt: iso(row.end_at),
      },
      push.windowStart,
      push.windowEnd,
    )) continue;
    if (seen.has(`${row.calendar_id}:${row.google_event_id}`)) continue;
    await sql.query("update calendar_events set status = 'cancelled', updated_at = now(), last_synced_at = $3 where id = $1 and user_id = $2", [
      row.id,
      userId,
      push.syncedAt,
    ]);
  }

  await sql.query(
    `insert into calendar_sync_state (id, user_id, last_synced_at, last_status, last_error, window_start, window_end)
     values (1, $1, $2, 'ok', null, $3, $4)
     on conflict (id) do update set
       user_id = excluded.user_id,
       last_synced_at = excluded.last_synced_at,
       last_status = 'ok',
       last_error = null,
       window_start = excluded.window_start,
       window_end = excluded.window_end
     where calendar_sync_state.user_id = excluded.user_id or calendar_sync_state.user_id = '' or calendar_sync_state.user_id = 'pending'`,
    [userId, push.syncedAt, push.windowStart, push.windowEnd],
  );

  const pull = await readRoutinePull();
  return { syncedCount, pendingMutations: pull.pendingMutations };
}

async function applyAck(userId: string, ack: AckMutation): Promise<void> {
  const sql = await db();
  const rows = await sql.query<{
    id: string;
    action: PendingMutation["action"];
    local_event_id: string | null;
    google_event_id: string | null;
    status: string;
  }>("select id, action, local_event_id, google_event_id, status from calendar_outbox where id = $1 and user_id = $2", [ack.id, userId]);
  const row = rows[0];
  if (!row || row.status !== "pending") return;
  if (ack.status === "failed") {
    await sql.query(
      "update calendar_outbox set status = 'failed', error_message = $3, updated_at = now() where id = $1 and user_id = $2",
      [ack.id, userId, ack.error ?? "The routine could not apply this edit."],
    );
    return;
  }
  if (row.action === "create" && row.local_event_id && ack.googleEventId) {
    await sql.query(
      "update calendar_events set google_event_id = $3, pending_mutation_id = null, updated_at = now() where id = $1 and user_id = $2",
      [row.local_event_id, userId, ack.googleEventId],
    );
  } else if (row.action === "delete" && row.local_event_id) {
    await sql.query("update calendar_events set status = 'cancelled', pending_mutation_id = null, updated_at = now() where id = $1 and user_id = $2", [
      row.local_event_id,
      userId,
    ]);
  } else if (row.local_event_id) {
    await sql.query("update calendar_events set pending_mutation_id = null, updated_at = now() where id = $1 and user_id = $2", [row.local_event_id, userId]);
  }
  await sql.query(
    "update calendar_outbox set status = 'applied', google_event_id = coalesce($3, google_event_id), error_message = null, updated_at = now() where id = $1 and user_id = $2",
    [ack.id, userId, ack.googleEventId ?? null],
  );
}

async function upsertSyncedEvent(userId: string, id: string, event: SyncEventInput, syncedAt: string): Promise<void> {
  const sql = await db();
  const allDay = event.allDay;
  const range = allDay ? normalizeAllDayRange(event.start, event.end) : null;
  const colorId = await resolveSyncedColorId(userId, id, event);
  await sql.query(
    `insert into calendar_events (
       id, user_id, google_event_id, calendar_id, title, description, location,
       start_at, end_at, all_day, start_date, end_date, status, pending_mutation_id, updated_at, last_synced_at, color_id
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,null,now(),$14,$15)
     on conflict (id) do update set
       google_event_id = excluded.google_event_id,
       calendar_id = excluded.calendar_id,
       title = excluded.title,
       description = excluded.description,
       location = excluded.location,
       start_at = excluded.start_at,
       end_at = excluded.end_at,
       all_day = excluded.all_day,
       start_date = excluded.start_date,
       end_date = excluded.end_date,
       status = excluded.status,
       color_id = coalesce(excluded.color_id, calendar_events.color_id),
       updated_at = now(),
       last_synced_at = excluded.last_synced_at
     where calendar_events.user_id = excluded.user_id`,
    [
      id,
      userId,
      event.googleEventId ?? null,
      event.calendarId,
      event.title,
      event.description ?? null,
      event.location ?? null,
      allDay ? null : event.start,
      allDay ? null : event.end,
      allDay,
      range?.startDate ?? null,
      range?.endDate ?? null,
      event.status || "confirmed",
      syncedAt,
      colorId,
    ],
  );
}

export type EventDraft = {
  title: string;
  calendarId: string;
  allDay: boolean;
  start: string;
  end: string;
  location?: string;
  description?: string;
  colorId?: string | null;
};

export async function queueLocalMutation(
  userId: string,
  action: "create" | "update" | "delete",
  draft: EventDraft,
  localEventId?: string,
): Promise<{ eventId: string; mutationId: string }> {
  const sql = await db();
  const mutationId = crypto.randomUUID();
  const eventId = localEventId || crypto.randomUUID();
  const existing = localEventId
    ? await sql.query<EventRow>(
        `select ${EVENT_COLUMNS} from calendar_events where id = $1 and user_id = $2`,
        [localEventId, userId],
      )
    : [];
  const googleEventId = existing[0]?.google_event_id ?? null;
  if (action !== "create" && !existing[0]) throw new Error("That event is no longer here.");

  const times =
    action === "delete" ? { start: draft.start, end: draft.end } : requireMutationTimes(draft.allDay, draft.start, draft.end);

  if (action === "delete") {
    await sql.query("update calendar_events set status = 'cancelled', pending_mutation_id = $3, updated_at = now() where id = $1 and user_id = $2", [
      eventId,
      userId,
      mutationId,
    ]);
  } else {
    const allDay = draft.allDay;
    const range = allDay ? normalizeAllDayRange(times.start, times.end) : null;
    if (allDay && !range) throw new Error("Pick a date for the all-day event.");
    const colorId = draftColorId(draft, existing[0]);
    await sql.query(
      `insert into calendar_events (
         id, user_id, google_event_id, calendar_id, title, description, location,
         start_at, end_at, all_day, start_date, end_date, status, pending_mutation_id, updated_at, color_id
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'confirmed',$13,now(),$14)
       on conflict (id) do update set
         calendar_id = excluded.calendar_id,
         title = excluded.title,
         description = excluded.description,
         location = excluded.location,
         start_at = excluded.start_at,
         end_at = excluded.end_at,
         all_day = excluded.all_day,
         start_date = excluded.start_date,
         end_date = excluded.end_date,
         status = 'confirmed',
         pending_mutation_id = excluded.pending_mutation_id,
         color_id = excluded.color_id,
         updated_at = now()
       where calendar_events.user_id = excluded.user_id`,
      [
        eventId,
        userId,
        googleEventId,
        draft.calendarId,
        draft.title,
        draft.description ?? null,
        draft.location ?? null,
        allDay ? null : times.start,
        allDay ? null : times.end,
        allDay,
        range?.startDate ?? null,
        range?.endDate ?? null,
        mutationId,
        colorId,
      ],
    );
    if (shouldPropagateTitleColor(action, draft, existing[0], colorId)) {
      await propagateTitleColor(userId, draft.title, colorId, eventId);
    }
  }

  await sql.query(
    `insert into calendar_outbox (id, user_id, action, calendar_id, google_event_id, local_event_id, payload_json, status, created_at, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,'pending',now(),now())`,
    [
      mutationId,
      userId,
      action,
      draft.calendarId,
      googleEventId,
      eventId,
      JSON.stringify(
        mutationPayload({
          title: draft.title,
          calendarId: draft.calendarId,
          allDay: draft.allDay,
          start: times.start,
          end: times.end,
          location: draft.location ?? "",
          description: draft.description ?? "",
          ...(action === "delete" ? {} : { colorId: draftColorId(draft, existing[0]) }),
        }),
      ),
    ],
  );
  return { eventId, mutationId };
}

export async function setCalendarSelected(userId: string, calendarId: string, selected: boolean): Promise<void> {
  const sql = await db();
  await sql.query("update calendars set selected = $3, updated_at = now() where id = $1 and user_id = $2", [calendarId, userId, selected]);
}

export async function retryFailedMutation(userId: string, id: string): Promise<void> {
  const sql = await db();
  await sql.query(
    "update calendar_outbox set status = 'pending', error_message = null, updated_at = now() where id = $1 and user_id = $2 and status = 'failed'",
    [id, userId],
  );
}

export async function dismissFailedMutation(userId: string, id: string): Promise<void> {
  const sql = await db();
  const rows = await sql.query<{ local_event_id: string | null }>(
    "select local_event_id from calendar_outbox where id = $1 and user_id = $2 and status = 'failed'",
    [id, userId],
  );
  if (rows[0]?.local_event_id) {
    await sql.query("update calendar_events set pending_mutation_id = null, updated_at = now() where id = $1 and user_id = $2", [rows[0].local_event_id, userId]);
  }
  await sql.query("delete from calendar_outbox where id = $1 and user_id = $2 and status = 'failed'", [id, userId]);
}

function payloadTime(parsed: Record<string, unknown>, primary: string, alias: string): string {
  if (typeof parsed[primary] === "string" && parsed[primary]) return parsed[primary];
  if (typeof parsed[alias] === "string" && parsed[alias]) return parsed[alias];
  if (typeof parsed[primary] === "string") return parsed[primary];
  if (typeof parsed[alias] === "string") return parsed[alias];
  return "";
}

function parsePayload(raw: string): PendingMutation["payload"] {
  const empty = {
    title: "",
    calendarId: "",
    allDay: false,
    start: "",
    end: "",
    startTime: "",
    endTime: "",
    location: "",
    description: "",
  };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const start = payloadTime(parsed, "start", "startTime");
    const end = payloadTime(parsed, "end", "endTime");
    const payload: PendingMutation["payload"] = {
      title: typeof parsed.title === "string" ? parsed.title : "",
      calendarId: typeof parsed.calendarId === "string" ? parsed.calendarId : "",
      allDay: parsed.allDay === true,
      start,
      end,
      startTime: start,
      endTime: end,
      location: typeof parsed.location === "string" ? parsed.location : "",
      description: typeof parsed.description === "string" ? parsed.description : "",
    };
    if ("colorId" in parsed) {
      try {
        payload.colorId = parseGoogleEventColorId(parsed.colorId) ?? null;
      } catch {
        payload.colorId = null;
      }
    }
    return payload;
  } catch {
    return empty;
  }
}
