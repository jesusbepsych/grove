import type { Sql } from "../db.ts";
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
    await sql.query(
      `insert into bot_dispatches (
         id, bot_id, bot_name, routine_id, routine_name, run_at, body_markdown, is_read, created_at
       ) values ($1,$2,$3,$4,$5,$6,$7,false, now())
       on conflict (id) do update set
         bot_id = excluded.bot_id,
         bot_name = excluded.bot_name,
         routine_id = excluded.routine_id,
         routine_name = excluded.routine_name,
         run_at = excluded.run_at,
         body_markdown = excluded.body_markdown`,
      [
        dispatch.id,
        dispatch.botId,
        dispatch.botName,
        dispatch.routineId,
        dispatch.routineName,
        dispatch.runAt,
        dispatch.bodyMarkdown,
      ],
    );
    upsertedCount += 1;
  }
  return { upsertedCount };
}

export async function readUnreadByBotId(): Promise<Record<string, number>> {
  const sql = await db();
  const rows = await sql.query<{ bot_id: string; count: number }>(
    `select bot_id, count(*)::int as count
     from bot_dispatches
     where is_read = false
     group by bot_id`,
  );
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.bot_id] = Number(row.count ?? 0);
  return counts;
}

export async function listDispatches(query: DispatchListQuery): Promise<{
  dispatches: BotDispatch[];
  unreadByBotId: Record<string, number>;
}> {
  const sql = await db();
  const rows = query.botId
    ? await sql.query<DispatchRow>(
        `select ${SELECT_COLUMNS}
         from bot_dispatches
         where bot_id = $1
         order by run_at desc, created_at desc
         limit $2`,
        [query.botId, query.limit],
      )
    : await sql.query<DispatchRow>(
        `select ${SELECT_COLUMNS}
         from bot_dispatches
         order by run_at desc, created_at desc
         limit $1`,
        [query.limit],
      );
  return {
    dispatches: rows.map(rowToDispatch),
    unreadByBotId: await readUnreadByBotId(),
  };
}

export async function markDispatchesRead(input: DispatchReadInput): Promise<{
  ok: true;
  unreadByBotId: Record<string, number>;
}> {
  const sql = await db();
  if (input.id) {
    await sql.query("update bot_dispatches set is_read = true where id = $1", [input.id]);
  } else if (input.botId) {
    await sql.query("update bot_dispatches set is_read = true where bot_id = $1", [input.botId]);
  }
  return { ok: true, unreadByBotId: await readUnreadByBotId() };
}

export { unreadByBotId };
