import type { Sql } from "../db.ts";
import { isExcludedBot } from "./excluded-bots.ts";
import {
  unreadByBotId,
  type BotDispatch,
  type DispatchListQuery,
  type DispatchReadInput,
  type DispatchSyncItem,
} from "./dispatches.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setDispatchSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

async function ownerIdForWrite(): Promise<string> {
  const { currentGroveOwnerId } = await import("./grove-owner.server.ts");
  return currentGroveOwnerId();
}

type DispatchRow = {
  id: string;
  bot_id: string;
  bot_name: string;
  routine_id: string | null;
  routine_name: string | null;
  run_at: string | Date;
  body_markdown: string;
  is_read: boolean | string;
  created_at: string | Date;
};

function iso(value: string | Date | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function bool(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

function rowToDispatch(row: DispatchRow): BotDispatch {
  return {
    id: row.id,
    botId: row.bot_id,
    botName: row.bot_name,
    routineId: row.routine_id,
    routineName: row.routine_name,
    runAt: iso(row.run_at),
    bodyMarkdown: row.body_markdown,
    isRead: bool(row.is_read),
    createdAt: iso(row.created_at),
  };
}

const SELECT_COLUMNS = `id, bot_id, bot_name, routine_id, routine_name, run_at, body_markdown, is_read, created_at`;

export async function upsertDispatches(dispatches: DispatchSyncItem[]): Promise<{ upsertedCount: number }> {
  const sql = await db();
  let upsertedCount = 0;
  for (const dispatch of dispatches) {
    if (isExcludedBot(dispatch.botId, dispatch.botName)) continue;
    await sql.query(
      `insert into bot_dispatches (
         id, bot_id, bot_name, routine_id, routine_name, run_at, body_markdown, is_read, created_at, user_id
       ) values ($1,$2,$3,$4,$5,$6,$7,false, now(), $8)
       on conflict (id) do update set
         bot_id = excluded.bot_id,
         bot_name = excluded.bot_name,
         routine_id = excluded.routine_id,
         routine_name = excluded.routine_name,
         run_at = excluded.run_at,
         body_markdown = excluded.body_markdown,
         user_id = case when bot_dispatches.user_id = '' then excluded.user_id else bot_dispatches.user_id end`,
      [
        dispatch.id,
        dispatch.botId,
        dispatch.botName,
        dispatch.routineId,
        dispatch.routineName,
        dispatch.runAt,
        dispatch.bodyMarkdown,
        await ownerIdForWrite(),
      ],
    );
    upsertedCount += 1;
  }
  return { upsertedCount };
}

export async function readUnreadByBotId(userId?: string): Promise<Record<string, number>> {
  const sql = await db();
  const rows = await sql.query<{ bot_id: string; count: number }>(
    `select bot_id, count(*)::int as count
     from bot_dispatches
     where is_read = false${userId ? " and user_id = $1" : ""}
     group by bot_id`,
    userId ? [userId] : [],
  );
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.bot_id] = Number(row.count ?? 0);
  return counts;
}

export async function listDispatches(
  query: DispatchListQuery,
  userId?: string,
): Promise<{
  dispatches: BotDispatch[];
  unreadByBotId: Record<string, number>;
}> {
  if (userId) {
    const { claimGroveOwner } = await import("./grove-owner.server.ts");
    await claimGroveOwner(userId);
  }
  const sql = await db();
  const rows = query.botId
    ? await sql.query<DispatchRow>(
        `select ${SELECT_COLUMNS}
         from bot_dispatches
         where bot_id = $1${userId ? " and user_id = $3" : ""}
         order by run_at desc, created_at desc
         limit $2`,
        userId ? [query.botId, query.limit, userId] : [query.botId, query.limit],
      )
    : await sql.query<DispatchRow>(
        `select ${SELECT_COLUMNS}
         from bot_dispatches
         ${userId ? "where user_id = $2" : ""}
         order by run_at desc, created_at desc
         limit $1`,
        userId ? [query.limit, userId] : [query.limit],
      );
  return {
    dispatches: rows.map(rowToDispatch).filter((dispatch) => !isExcludedBot(dispatch.botId, dispatch.botName)),
    unreadByBotId: await readUnreadByBotId(userId),
  };
}

export async function markDispatchesRead(
  input: DispatchReadInput,
  userId?: string,
): Promise<{
  ok: true;
  unreadByBotId: Record<string, number>;
}> {
  if (userId) {
    const { claimGroveOwner } = await import("./grove-owner.server.ts");
    await claimGroveOwner(userId);
  }
  const sql = await db();
  if (input.id) {
    await sql.query(
      `update bot_dispatches set is_read = true where id = $1${userId ? " and user_id = $2" : ""}`,
      userId ? [input.id, userId] : [input.id],
    );
  } else if (input.botId) {
    await sql.query(
      `update bot_dispatches set is_read = true where bot_id = $1${userId ? " and user_id = $2" : ""}`,
      userId ? [input.botId, userId] : [input.botId],
    );
  }
  return { ok: true, unreadByBotId: await readUnreadByBotId(userId) };
}

export { unreadByBotId };
