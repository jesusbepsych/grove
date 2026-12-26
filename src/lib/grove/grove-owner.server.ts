import type { Sql } from "../db.ts";
import { claimCalendarOwner } from "./calendar-store.server.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setGroveOwnerSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

const PENDING_OWNER = "pending";

async function assignOwnedRows(userId: string): Promise<void> {
  const sql = await db();
  await sql.query("update mail_accounts set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update mail_messages set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update mail_actions set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  await sql.query("update bot_dispatches set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  try {
    await sql.query("update invoices set user_id = $1 where user_id = '' or user_id = $2", [userId, PENDING_OWNER]);
  } catch {
    // The invoices table arrives with the ledger invoices migration.
  }
}

/** Claim the single Grove owner and attach unowned mail and dispatch rows to that person. */
export async function claimGroveOwner(userId: string): Promise<string> {
  const ownerId = await claimCalendarOwner(userId);
  await assignOwnedRows(ownerId);
  return ownerId;
}

export async function currentGroveOwnerId(): Promise<string> {
  try {
    const sql = await db();
    const owners = await sql.query<{ user_id: string }>("select user_id from calendar_owner limit 1");
    return owners[0]?.user_id ?? PENDING_OWNER;
  } catch {
    return PENDING_OWNER;
  }
}
