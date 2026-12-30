import type { Sql } from "../db.ts";
import { isExcludedBot } from "./excluded-bots.ts";
import {
  effectiveLiveStatus,
  type BotLiveStatus,
  type BotLiveStatusView,
  type BotLiveStatusWrite,
} from "./live-status.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setLiveStatusSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

type LiveStatusRow = {
  bot_id: string;
  bot_name: string;
  status: string;
  routine_id: string | null;
  routine_name: string | null;
  started_at: string | Date | null;
  finished_at: string | Date | null;
  last_dispatch_at: string | Date | null;
  updated_at: string | Date;
};

function iso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function rowToStatus(row: LiveStatusRow): BotLiveStatus {
  const status = row.status === "running" ? "running" : "idle";
  return {
    botId: row.bot_id,
    botName: row.bot_name,
    status,
    routineId: row.routine_id,
    routineName: row.routine_name,
    startedAt: iso(row.started_at),
    finishedAt: iso(row.finished_at),
    lastDispatchAt: iso(row.last_dispatch_at),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
  };
}

const SELECT_COLUMNS = `bot_id, bot_name, status, routine_id, routine_name, started_at, finished_at, last_dispatch_at, updated_at`;

async function readStatus(botId: string): Promise<BotLiveStatus | null> {
  const sql = await db();
  const rows = await sql.query<LiveStatusRow>(
    `select ${SELECT_COLUMNS} from bot_live_status where bot_id = $1`,
    [botId],
  );
  return rows[0] ? rowToStatus(rows[0]) : null;
}

export async function writeBotLiveStatus(
  input: BotLiveStatusWrite,
  now = new Date(),
): Promise<BotLiveStatus> {
  if (isExcludedBot(input.botId, input.botName)) {
    throw new Error("That bot is not tracked in Grove.");
  }
  const sql = await db();
  const stamp = (input.at ? new Date(input.at) : now).toISOString();
  const updatedAt = now.toISOString();
  const existing = await readStatus(input.botId);
  const botName = input.botName || existing?.botName || input.botId;

  if (input.status === "running") {
    await sql.query(
      `insert into bot_live_status (
         bot_id, bot_name, status, routine_id, routine_name, started_at, finished_at, last_dispatch_at, updated_at
       ) values ($1,$2,'running',$3,$4,$5,null,$6,$7)
       on conflict (bot_id) do update set
         bot_name = excluded.bot_name,
         status = 'running',
         routine_id = excluded.routine_id,
         routine_name = excluded.routine_name,
         started_at = excluded.started_at,
         finished_at = null,
         updated_at = excluded.updated_at`,
      [
        input.botId,
        botName,
        input.routineId,
        input.routineName,
        stamp,
        existing?.lastDispatchAt ?? null,
        updatedAt,
      ],
    );
  } else {
    const routineId = input.routineId ?? existing?.routineId ?? null;
    const routineName = input.routineName ?? existing?.routineName ?? null;
    await sql.query(
      `insert into bot_live_status (
         bot_id, bot_name, status, routine_id, routine_name, started_at, finished_at, last_dispatch_at, updated_at
       ) values ($1,$2,'idle',$3,$4,$5,$6,$7,$8)
       on conflict (bot_id) do update set
         bot_name = excluded.bot_name,
         status = 'idle',
         routine_id = coalesce($3, bot_live_status.routine_id),
         routine_name = coalesce($4, bot_live_status.routine_name),
         finished_at = excluded.finished_at,
         updated_at = excluded.updated_at`,
      [
        input.botId,
        botName,
        routineId,
        routineName,
        existing?.startedAt ?? null,
        stamp,
        existing?.lastDispatchAt ?? null,
        updatedAt,
      ],
    );
  }

  const saved = await readStatus(input.botId);
  if (!saved) throw new Error("Could not save bot status.");
  return saved;
}

export async function finishLiveRunsForDispatches(
  dispatches: Array<{
    botId: string;
    botName: string;
    routineId: string | null;
    routineName: string | null;
    runAt: string;
  }>,
  now = new Date(),
): Promise<void> {
  if (dispatches.length === 0) return;
  const latest = new Map<string, (typeof dispatches)[number]>();
  for (const dispatch of dispatches) {
    const previous = latest.get(dispatch.botId);
    if (!previous || dispatch.runAt >= previous.runAt) latest.set(dispatch.botId, dispatch);
  }
  const sql = await db();
  const finishedAt = now.toISOString();
  for (const dispatch of latest.values()) {
    const lastDispatchAt = iso(dispatch.runAt) ?? finishedAt;
    await sql.query(
      `insert into bot_live_status (
         bot_id, bot_name, status, routine_id, routine_name, started_at, finished_at, last_dispatch_at, updated_at
       ) values ($1,$2,'idle',$3,$4,null,$5,$6,$5)
       on conflict (bot_id) do update set
         bot_name = excluded.bot_name,
         status = 'idle',
         routine_id = coalesce(excluded.routine_id, bot_live_status.routine_id),
         routine_name = coalesce(excluded.routine_name, bot_live_status.routine_name),
         finished_at = excluded.finished_at,
         last_dispatch_at = excluded.last_dispatch_at,
         updated_at = excluded.updated_at`,
      [
        dispatch.botId,
        dispatch.botName || dispatch.botId,
        dispatch.routineId,
        dispatch.routineName,
        finishedAt,
        lastDispatchAt,
      ],
    );
  }
}

export async function listBotLiveStatuses(now = new Date()): Promise<{
  serverTime: string;
  statuses: BotLiveStatusView[];
}> {
  const sql = await db();
  const rows = await sql.query<LiveStatusRow>(
    `select ${SELECT_COLUMNS} from bot_live_status order by bot_name asc, bot_id asc`,
  );
  const nowMs = now.getTime();
  return {
    serverTime: now.toISOString(),
    statuses: rows.filter((row) => !isExcludedBot(row.bot_id, row.bot_name)).map((row) => effectiveLiveStatus(rowToStatus(row), nowMs)),
  };
}
