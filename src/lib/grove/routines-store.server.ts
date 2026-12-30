import type { Sql } from "../db.ts";
import { normalizeCronSchedule } from "./cron-schedule.ts";
import { isExcludedBot } from "./excluded-bots.ts";
import {
  isInternalBot,
  isInternalRoutine,
  isManualRun,
  isVisibleNonInternalRoutine,
  manualRoutineId,
  normalizeRunStatus,
  parseActionPayload,
  type AckAction,
  type BotActionName,
  type PendingBotAction,
  type RoutinesPush,
  type SyncRunInput,
} from "./routines-sync.ts";
import type {
  BotActionRow,
  BotMessageRow,
  GrokBotRow,
  GrokBotsSnapshot,
  GrokManualRunTally,
  GrokRoutineRow,
  GrokRunRow,
} from "./routines-types.ts";

export type {
  BotActionRow,
  BotMessageRow,
  GrokBotRow,
  GrokBotsSnapshot,
  GrokManualRunTally,
  GrokRoutineRow,
  GrokRunRow,
};

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setRoutinesSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

const STALE_DELIVERED_MS = 10 * 60 * 1000;
const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000;
const MAX_RETRIES = 3;

function iso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function bool(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

export async function readGrokBotsSnapshot(): Promise<GrokBotsSnapshot> {
  await pruneRoutineBotManualRuns();
  const sql = await db();
  const state = await sql.query<{
    last_synced_at: string | Date | null;
    last_status: string | null;
    last_error: string | null;
  }>("select last_synced_at, last_status, last_error from grok_sync_state where id = 1");
  const bots = await sql.query<{
    id: string;
    name: string;
    connected: boolean;
    internal: boolean;
    present: boolean;
    first_seen_at: string | Date;
    last_seen_at: string | Date;
    descriptor: string | null;
    display_name: string | null;
  }>("select id, name, connected, internal, present, first_seen_at, last_seen_at, descriptor, display_name from grok_bots order by name asc");
  const routines = await sql.query<{
    id: string;
    bot_id: string;
    name: string;
    state: string;
    trigger_kind: string;
    cron: string | null;
    timezone: string | null;
    schedule_json: string | null;
    next_run_at: string | Date | null;
    last_run_status: string | null;
    last_run_at: string | Date | null;
    run_count: number;
    internal: boolean;
    show_in_grove: boolean;
    present: boolean;
    desired_json: string | null;
    pending_action_id: string | null;
  }>(
    `select id, bot_id, name, state, trigger_kind, cron, timezone, schedule_json, next_run_at, last_run_status, last_run_at,
            run_count, internal, show_in_grove, present, desired_json, pending_action_id
     from grok_routines order by name asc`,
  );
  const runs = await sql.query<{
    id: string;
    routine_id: string;
    bot_id: string;
    status: string;
    started_at: string | Date;
    finished_at: string | Date | null;
    trigger_source: string | null;
    action_id: string | null;
    summary: string | null;
  }>(
    `select id, routine_id, bot_id, status, started_at, finished_at, trigger_source, action_id, summary
     from grok_routine_runs order by started_at desc limit 80`,
  );
  const manualRuns = await sql.query<{
    id: string;
    routine_id: string;
    bot_id: string;
    status: string;
    started_at: string | Date;
    finished_at: string | Date | null;
    trigger_source: string | null;
    action_id: string | null;
    summary: string | null;
  }>(
    `select id, routine_id, bot_id, status, started_at, finished_at, trigger_source, action_id, summary
     from grok_routine_runs
     where trigger_source = 'manual_chat' or routine_id like 'manual:%'
     order by started_at desc
     limit 80`,
  );
  const manualTallies = await sql.query<{
    bot_id: string;
    routine_id: string;
    count: number;
    last_started_at: string | Date | null;
  }>(
    `select bot_id, routine_id, count(*)::int as count, max(started_at) as last_started_at
     from grok_routine_runs
     where trigger_source = 'manual_chat' or routine_id like 'manual:%'
     group by bot_id, routine_id`,
  );
  const actions = await sql.query<{
    id: string;
    action: string;
    bot_id: string | null;
    routine_id: string | null;
    payload_json: string;
    status: string;
    result_text: string | null;
    error_message: string | null;
    created_at: string | Date;
    delivered_at: string | Date | null;
  }>(
    `select id, action, bot_id, routine_id, payload_json, status, result_text, error_message, created_at, delivered_at
     from bot_action_outbox
     where status in ('pending', 'delivered', 'applied', 'failed', 'expired')
     order by created_at desc
     limit 80`,
  );
  const messages = await sql.query<{
    id: string;
    bot_id: string;
    action_id: string | null;
    direction: string;
    body: string;
    created_at: string | Date;
  }>("select id, bot_id, action_id, direction, body, created_at from bot_messages order by created_at desc limit 80");
  const visibleBots = bots.filter((row) => !isExcludedBot(row.id, row.name));
  const visibleBotIds = new Set(visibleBots.map((row) => row.id));
  return {
    lastSyncedAt: iso(state[0]?.last_synced_at ?? null),
    lastStatus: state[0]?.last_status ?? null,
    lastError: state[0]?.last_error ?? null,
    bots: visibleBots.map((row) => ({
      id: row.id,
      name: row.name,
      connected: bool(row.connected),
      internal: bool(row.internal),
      present: bool(row.present),
      firstSeenAt: iso(row.first_seen_at) ?? new Date().toISOString(),
      lastSeenAt: iso(row.last_seen_at) ?? new Date().toISOString(),
      descriptor: row.descriptor ?? null,
      displayName: row.display_name ?? null,
    })),
    routines: routines.filter((row) => visibleBotIds.has(row.bot_id)).map((row) => {
      const schedule = normalizeCronSchedule(row.cron, row.timezone);
      return {
        id: row.id,
        botId: row.bot_id,
        name: row.name,
        state: row.state,
        triggerKind: row.trigger_kind,
        cron: schedule.cron || null,
        timezone: schedule.timezone ?? null,
        scheduleJson: row.schedule_json,
        nextRunAt: iso(row.next_run_at),
        lastRunStatus: row.last_run_status ? normalizeRunStatus(row.last_run_status) : row.last_run_status,
        lastRunAt: iso(row.last_run_at),
        runCount: Number(row.run_count ?? 0),
        internal: bool(row.internal),
        showInGrove: bool(row.show_in_grove),
        present: bool(row.present),
        desiredJson: row.desired_json,
        pendingActionId: row.pending_action_id,
      };
    }),
    runs: mergeRuns(runs, manualRuns).filter((row) => visibleBotIds.has(row.bot_id)).map((row) => ({
      id: row.id,
      routineId: row.routine_id,
      botId: row.bot_id,
      status: row.status,
      startedAt: iso(row.started_at) ?? "",
      finishedAt: iso(row.finished_at),
      triggerSource: row.trigger_source,
      actionId: row.action_id,
      summary: row.summary,
    })),
    actions: actions.filter((row) => !row.bot_id || visibleBotIds.has(row.bot_id) || !isExcludedBot(row.bot_id)).map((row) => ({
      id: row.id,
      action: row.action,
      botId: row.bot_id,
      routineId: row.routine_id,
      payload: parseActionPayload(row.payload_json) as { [key: string]: import("./routines-types.ts").JsonValue },
      status: row.status,
      resultText: row.result_text,
      errorMessage: row.error_message,
      createdAt: iso(row.created_at) ?? "",
      deliveredAt: iso(row.delivered_at),
    })),
    messages: messages.filter((row) => visibleBotIds.has(row.bot_id)).map((row) => ({
      id: row.id,
      botId: row.bot_id,
      actionId: row.action_id,
      direction: row.direction,
      body: row.body,
      createdAt: iso(row.created_at) ?? "",
    })),
    manualRuns: manualTallies.filter((row) => visibleBotIds.has(row.bot_id)).map((row) => ({
      botId: row.bot_id,
      routineId: row.routine_id,
      count: Number(row.count ?? 0),
      lastStartedAt: iso(row.last_started_at),
    })),
  };
}

function mergeRuns<T extends { id: string; started_at: string | Date }>(primary: T[], extra: T[]): T[] {
  const seen = new Set(primary.map((row) => row.id));
  const merged = [...primary];
  for (const row of extra) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(row);
  }
  return merged.sort((left, right) => {
    const leftAt = new Date(left.started_at).getTime();
    const rightAt = new Date(right.started_at).getTime();
    return rightAt - leftAt;
  });
}

export async function reclaimStaleActions(now = new Date()): Promise<void> {
  const sql = await db();
  const expireBefore = new Date(now.getTime() - EXPIRE_AFTER_MS).toISOString();
  const staleBefore = new Date(now.getTime() - STALE_DELIVERED_MS).toISOString();
  await sql.query(
    `update bot_action_outbox
     set status = 'expired', error_message = coalesce(error_message, 'This action expired before a Grok Bot applied it.'), updated_at = now()
     where status in ('pending', 'delivered') and created_at < $1`,
    [expireBefore],
  );
  await sql.query(
    `update bot_action_outbox
     set status = 'expired', error_message = coalesce(error_message, 'This action expired after too many delivery retries.'), updated_at = now()
     where status = 'delivered' and delivered_at is not null and delivered_at < $1 and retry_count >= $2`,
    [staleBefore, MAX_RETRIES],
  );
  await sql.query(
    `update bot_action_outbox
     set status = 'pending', retry_count = retry_count + 1, delivered_at = null, updated_at = now()
     where status = 'delivered' and delivered_at is not null and delivered_at < $1 and retry_count < $2 and created_at >= $3`,
    [staleBefore, MAX_RETRIES, expireBefore],
  );
}

export async function readPendingBotActions(options?: { markDelivered?: boolean; now?: Date }): Promise<{
  lastSyncedAt: string | null;
  pendingActions: PendingBotAction[];
  connectedBotIds: string[];
}> {
  await reclaimStaleActions(options?.now);
  const sql = await db();
  const state = await sql.query<{ last_synced_at: string | Date | null }>(
    "select last_synced_at from grok_sync_state where id = 1",
  );
  const connected = await sql.query<{ id: string; name: string }>(
    "select id, name from grok_bots where connected = true and present = true order by name asc",
  );
  const rows = await sql.query<{
    id: string;
    action: BotActionName;
    bot_id: string | null;
    routine_id: string | null;
    payload_json: string;
    created_at: string | Date;
  }>(
    "select id, action, bot_id, routine_id, payload_json, created_at from bot_action_outbox where status = 'pending' order by created_at asc",
  );
  if (options?.markDelivered && rows.length > 0) {
    for (const row of rows) {
      await sql.query(
        "update bot_action_outbox set status = 'delivered', delivered_at = now(), updated_at = now() where id = $1 and status = 'pending'",
        [row.id],
      );
    }
    const { markNeedsYouDelivered } = await import("./projects-store.server.ts");
    await markNeedsYouDelivered(rows.map((row) => row.id));
  }
  return {
    lastSyncedAt: iso(state[0]?.last_synced_at ?? null),
    pendingActions: rows
      .filter((row) => !row.bot_id || !isExcludedBot(row.bot_id))
      .map((row) => ({
        id: row.id,
        action: row.action,
        botId: row.bot_id,
        routineId: row.routine_id,
        payload: parseActionPayload(row.payload_json),
        createdAt: iso(row.created_at) ?? "",
      })),
    connectedBotIds: connected.filter((row) => !isExcludedBot(row.id, row.name)).map((row) => row.id),
  };
}

export async function applyRoutinesPush(push: RoutinesPush): Promise<{ pendingActions: PendingBotAction[] }> {
  const sql = await db();
  const seenBots = new Set<string>();
  const botNames = new Map<string, string>();
  const excludedIds = new Set<string>();

  for (const bot of push.bots) {
    if (isExcludedBot(bot.id, bot.name)) {
      excludedIds.add(bot.id);
      continue;
    }
    seenBots.add(bot.id);
    botNames.set(bot.id, bot.name);
    const internal = isInternalBot(bot.id, bot.name);
    await sql.query(
      `insert into grok_bots (id, name, connected, internal, present, first_seen_at, last_seen_at, updated_at)
       values ($1, $2, true, $3, true, now(), now(), now())
       on conflict (id) do update set
         name = excluded.name,
         internal = excluded.internal,
         present = true,
         last_seen_at = now(),
         updated_at = now()`,
      // descriptor and display_name are intentionally omitted so sync upserts never overwrite a custom value.
      [bot.id, bot.name, internal],
    );
  }

  const seenRoutines = new Set<string>();
  for (const routine of push.routines) {
    if (excludedIds.has(routine.botId) || isExcludedBot(routine.botId, botNames.get(routine.botId) ?? "")) continue;
    seenRoutines.add(routine.id);
    if (!seenBots.has(routine.botId)) {
      const fallbackName = botNames.get(routine.botId) || routine.botId;
      seenBots.add(routine.botId);
      botNames.set(routine.botId, fallbackName);
      await sql.query(
        `insert into grok_bots (id, name, connected, internal, present, first_seen_at, last_seen_at, updated_at)
         values ($1, $2, true, $3, true, now(), now(), now())
         on conflict (id) do update set present = true, last_seen_at = now(), updated_at = now()`,
        [routine.botId, fallbackName, isInternalBot(routine.botId, fallbackName)],
      );
    }
    const botName = botNames.get(routine.botId) ?? "";
    const internal = isInternalRoutine(routine.id, routine.botId, botName);
    const showInGrove = !internal;
    const schedule = normalizeCronSchedule(routine.cron, routine.timezone);
    const lastRunStatus = routine.lastRunStatus ? normalizeRunStatus(routine.lastRunStatus) : null;
    await sql.query(
      `insert into grok_routines (
         id, bot_id, name, state, trigger_kind, cron, timezone, schedule_json, next_run_at,
         last_run_status, last_run_at, run_count, internal, show_in_grove, present, last_synced_at, updated_at
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,true,$14,now())
       on conflict (id) do update set
         bot_id = excluded.bot_id,
         name = excluded.name,
         state = excluded.state,
         trigger_kind = excluded.trigger_kind,
         cron = excluded.cron,
         timezone = excluded.timezone,
         schedule_json = excluded.schedule_json,
         next_run_at = excluded.next_run_at,
         last_run_status = excluded.last_run_status,
         last_run_at = excluded.last_run_at,
         internal = excluded.internal,
         present = true,
         last_synced_at = excluded.last_synced_at,
         updated_at = now()`,
      [
        routine.id,
        routine.botId,
        routine.name,
        routine.state,
        routine.triggerKind,
        schedule.cron || null,
        schedule.timezone ?? null,
        routine.scheduleJson ?? null,
        routine.nextRunAt ?? null,
        lastRunStatus,
        routine.lastRunAt ?? null,
        internal,
        showInGrove,
        push.syncedAt,
      ],
    );
  }

  const currentBots = await sql.query<{ id: string }>("select id from grok_bots");
  for (const row of currentBots) {
    if (!seenBots.has(row.id)) {
      await sql.query("update grok_bots set present = false, updated_at = now() where id = $1", [row.id]);
    }
  }
  const currentRoutines = await sql.query<{ id: string }>("select id from grok_routines");
  for (const row of currentRoutines) {
    if (!seenRoutines.has(row.id)) {
      await sql.query("update grok_routines set present = false, updated_at = now() where id = $1", [row.id]);
    }
  }

  const routineBotIds = await readRoutineBotIds();
  for (const run of push.runs) {
    if (excludedIds.has(run.botId) || isExcludedBot(run.botId, botNames.get(run.botId) ?? "")) continue;
    if (isManualRun(run) && routineBotIds.has(run.botId)) continue;
    await insertRoutineRun(run);
  }

  for (const routine of push.routines) {
    if (excludedIds.has(routine.botId) || isExcludedBot(routine.botId, botNames.get(routine.botId) ?? "")) continue;
    const lastRunAt = routine.lastRunAt?.trim() ?? "";
    const lastRunStatus = routine.lastRunStatus ? normalizeRunStatus(routine.lastRunStatus) : "";
    if (!lastRunAt || !lastRunStatus || !Number.isFinite(Date.parse(lastRunAt))) continue;
    await insertRoutineRun({
      id: `${routine.id}:${lastRunAt}`,
      routineId: routine.id,
      botId: routine.botId,
      status: lastRunStatus,
      startedAt: lastRunAt,
      finishedAt: lastRunAt,
      triggerSource: routine.triggerKind === "cron" ? "cron" : routine.triggerKind,
    });
  }

  await pruneRoutineBotManualRuns();
  await recountRoutineRuns();

  for (const ack of push.ackActions) {
    await applyAck(ack);
  }

  for (const message of push.messages) {
    if (excludedIds.has(message.botId) || isExcludedBot(message.botId, botNames.get(message.botId) ?? "")) continue;
    await sql.query(
      `insert into bot_messages (id, bot_id, action_id, direction, body, created_at)
       values ($1,$2,$3,'from_bot',$4, coalesce($5::timestamptz, now()))
       on conflict (id) do nothing`,
      [message.id, message.botId, message.actionId ?? null, message.body, message.createdAt ?? null],
    );
  }

  await purgeExcludedBots();

  await sql.query(
    `insert into grok_sync_state (id, last_synced_at, last_status, last_error)
     values (1, $1, 'ok', null)
     on conflict (id) do update set
       last_synced_at = excluded.last_synced_at,
       last_status = 'ok',
       last_error = null`,
    [push.syncedAt],
  );

  const pull = await readPendingBotActions({ markDelivered: false });
  return { pendingActions: pull.pendingActions };
}

async function applyAck(ack: AckAction): Promise<void> {
  const sql = await db();
  const rows = await sql.query<{ id: string; status: string; routine_id: string | null }>(
    "select id, status, routine_id from bot_action_outbox where id = $1",
    [ack.id],
  );
  const row = rows[0];
  if (!row || (row.status !== "pending" && row.status !== "delivered")) return;
  if (ack.status === "failed") {
    await sql.query(
      "update bot_action_outbox set status = 'failed', error_message = $2, result_text = $3, updated_at = now() where id = $1",
      [ack.id, ack.error ?? "The Grok Bot could not apply this action.", ack.resultText ?? null],
    );
  } else {
    await sql.query(
      "update bot_action_outbox set status = 'applied', result_text = $2, error_message = null, updated_at = now() where id = $1",
      [ack.id, ack.resultText ?? null],
    );
  }
  if (row.routine_id) {
    await sql.query(
      "update grok_routines set desired_json = null, pending_action_id = null, updated_at = now() where id = $1 and pending_action_id = $2",
      [row.routine_id, ack.id],
    );
  }
  const { applyNeedsYouAck } = await import("./projects-store.server.ts");
  await applyNeedsYouAck(ack);
}

export async function queueBotAction(input: {
  action: BotActionName;
  botId?: string;
  routineId?: string;
  payload?: Record<string, unknown> | { [key: string]: import("./routines-types.ts").JsonValue };
  createdBy: string;
}): Promise<{ actionId: string }> {
  const sql = await db();
  const actionId = crypto.randomUUID();
  const payload = input.payload ?? {};
  await sql.query(
    `insert into bot_action_outbox (id, action, bot_id, routine_id, payload_json, status, created_by, created_at, updated_at)
     values ($1,$2,$3,$4,$5,'pending',$6,now(),now())`,
    [actionId, input.action, input.botId ?? null, input.routineId ?? null, JSON.stringify(payload), input.createdBy],
  );
  if (input.action === "send_message" && input.botId) {
    const body = typeof payload.body === "string" ? payload.body : typeof payload.message === "string" ? payload.message : "";
    if (body.trim()) {
      await sql.query(
        `insert into bot_messages (id, bot_id, action_id, direction, body, created_at)
         values ($1,$2,$3,'to_bot',$4,now())`,
        [crypto.randomUUID(), input.botId, actionId, body.trim()],
      );
      if (await botIsManualOnlyInStore(input.botId)) {
        await logManualBotRun({
          botId: input.botId,
          actionId,
          summary: undefined,
        });
      }
    }
  }
  if (input.routineId && (input.action === "pause" || input.action === "resume" || input.action === "update_schedule" || input.action === "run_now")) {
    const desired =
      input.action === "pause"
        ? { state: "paused" }
        : input.action === "resume"
          ? { state: "enabled" }
          : input.action === "update_schedule"
            ? payload
            : { runNow: true };
    await sql.query(
      "update grok_routines set desired_json = $2, pending_action_id = $3, updated_at = now() where id = $1",
      [input.routineId, JSON.stringify(desired), actionId],
    );
  }
  return { actionId };
}

export async function logManualBotRun(input: {
  botId: string;
  startedAt?: string;
  actionId?: string;
  summary?: string;
}): Promise<{ id: string }> {
  const botId = input.botId.trim();
  if (!botId) throw new Error("Bot id is required.");
  if (!(await botIsManualOnlyInStore(botId))) {
    throw new Error("Routine bots are tracked by scheduled runs, not manual sessions.");
  }
  const startedAt = input.startedAt?.trim() || new Date().toISOString();
  const routineId = manualRoutineId(botId);
  const id = `${routineId}:${startedAt}`;
  await insertRoutineRun({
    id,
    routineId,
    botId,
    status: "success",
    startedAt,
    finishedAt: startedAt,
    triggerSource: "manual_chat",
    actionId: input.actionId,
    summary: input.summary,
  });
  return { id };
}

async function readRoutineBotIds(): Promise<Set<string>> {
  const sql = await db();
  const rows = await sql.query<{
    bot_id: string;
    present: boolean;
    internal: boolean;
    show_in_grove: boolean;
  }>("select bot_id, present, internal, show_in_grove from grok_routines");
  const ids = new Set<string>();
  for (const row of rows) {
    if (
      isVisibleNonInternalRoutine({
        botId: row.bot_id,
        present: bool(row.present),
        internal: bool(row.internal),
        showInGrove: bool(row.show_in_grove),
      })
    ) {
      ids.add(row.bot_id);
    }
  }
  return ids;
}

async function botIsManualOnlyInStore(botId: string): Promise<boolean> {
  const routineBotIds = await readRoutineBotIds();
  return !routineBotIds.has(botId);
}

async function pruneRoutineBotManualRuns(): Promise<void> {
  const sql = await db();
  await sql.query(
    `delete from grok_routine_runs
     where (trigger_source = 'manual_chat' or routine_id like 'manual:%')
       and bot_id in (
         select bot_id from grok_routines
         where present = true and internal = false and show_in_grove = true
       )`,
  );
}

async function insertRoutineRun(run: SyncRunInput): Promise<void> {
  const sql = await db();
  await sql.query(
    `insert into grok_routine_runs (id, routine_id, bot_id, status, started_at, finished_at, trigger_source, action_id, summary)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict do nothing`,
    [
      run.id,
      run.routineId,
      run.botId,
      normalizeRunStatus(run.status) || run.status,
      run.startedAt,
      run.finishedAt ?? null,
      run.triggerSource ?? (isManualRun(run) ? "manual_chat" : null),
      run.actionId ?? null,
      run.summary ?? null,
    ],
  );
}

async function recountRoutineRuns(): Promise<void> {
  const sql = await db();
  await sql.query(
    `update grok_routines
     set run_count = coalesce((
       select count(*)::int from grok_routine_runs where grok_routine_runs.routine_id = grok_routines.id
     ), 0),
     updated_at = now()`,
  );
}

export async function setGrokBotConnected(botId: string, connected: boolean): Promise<void> {
  const sql = await db();
  await sql.query("update grok_bots set connected = $2, updated_at = now() where id = $1", [botId, connected]);
}

export async function setGrokBotDescriptor(botId: string, descriptor: string | null): Promise<void> {
  const sql = await db();
  await sql.query("update grok_bots set descriptor = $2, updated_at = now() where id = $1", [botId, descriptor]);
}

export async function setGrokBotDisplayName(botId: string, displayName: string | null): Promise<void> {
  const sql = await db();
  await sql.query("update grok_bots set display_name = $2, updated_at = now() where id = $1", [botId, displayName]);
}

export async function purgeExcludedBots(): Promise<void> {
  const sql = await db();
  const excluded = await sql.query<{ id: string; name: string | null }>(
    "select id, name from grok_bots where id in ('0e007f9c-a22a-4303-8c14-a0089a4526b9', '3080200e-c9e9-4992-97c5-7783f0d7e997') or lower(trim(name)) = 'x growth builder'",
  );
  const ids = new Set(excluded.map((row) => row.id));
  ids.add("0e007f9c-a22a-4303-8c14-a0089a4526b9");
  ids.add("3080200e-c9e9-4992-97c5-7783f0d7e997");
  for (const id of ids) {
    await sql.query("delete from grok_routine_runs where bot_id = $1", [id]);
    await sql.query("delete from bot_messages where bot_id = $1", [id]);
    await sql.query("delete from bot_action_outbox where bot_id = $1", [id]);
    await sql.query("delete from grok_bots where id = $1", [id]);
  }
}

export async function setGrokRoutineVisible(routineId: string, showInGrove: boolean): Promise<void> {
  const sql = await db();
  await sql.query("update grok_routines set show_in_grove = $2, updated_at = now() where id = $1", [routineId, showInGrove]);
}

export async function retryBotAction(actionId: string): Promise<void> {
  const sql = await db();
  await sql.query(
    `update bot_action_outbox
     set status = 'pending', error_message = null, delivered_at = null, retry_count = 0, updated_at = now()
     where id = $1 and status in ('failed', 'expired')`,
    [actionId],
  );
}

export async function dismissBotAction(actionId: string): Promise<void> {
  const sql = await db();
  const rows = await sql.query<{ routine_id: string | null }>(
    "select routine_id from bot_action_outbox where id = $1 and status in ('failed', 'expired')",
    [actionId],
  );
  if (rows[0]?.routine_id) {
    await sql.query(
      "update grok_routines set desired_json = null, pending_action_id = null, updated_at = now() where id = $1 and pending_action_id = $2",
      [rows[0].routine_id, actionId],
    );
  }
  await sql.query("delete from bot_action_outbox where id = $1 and status in ('failed', 'expired')", [actionId]);
}
