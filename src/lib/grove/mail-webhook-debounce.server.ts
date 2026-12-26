import type { Sql } from "../db.ts";
import type { MailroomActionWebhookPayload, MailroomActionsTriggerResult } from "./mail-actions-trigger.ts";
import {
  MAILROOM_WEBHOOK_FLUSH_LOCK_MS,
  MAILROOM_WEBHOOK_MIN_INTERVAL_MS,
  mailroomWebhookFlushReady,
  nextMailroomWebhookDueAt,
} from "./mail-webhook-debounce.ts";

const DEBOUNCE_ID = "mailroom";

let sqlForTests: Sql | null = null;
let notifyForTests: boolean | null = null;
let triggerOptionsForTests: {
  fetchImpl?: typeof fetch;
  env?: { GROVE_SYNC_SECRET?: string; GROVE_MAILROOM_WEBHOOK_URL?: string };
} | null = null;
let nowForTests: number | null = null;
let scheduleFlush = true;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

type DebounceRow = {
  webhook_pending_since: string | Date | null;
  webhook_due_at: string | Date | null;
  last_webhook_sent_at: string | Date | null;
  last_queued_at: string | Date | null;
  last_payload_json: string | null;
  flush_lock_until: string | Date | null;
};

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setMailWebhookSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

/** Test hook: record webhook attempts without talking to the live routine. */
export function setMailWebhookNotifyForTests(enabled: boolean | null): void {
  notifyForTests = enabled;
}

export function setMailWebhookTriggerForTests(
  options: {
    fetchImpl?: typeof fetch;
    env?: { GROVE_SYNC_SECRET?: string; GROVE_MAILROOM_WEBHOOK_URL?: string };
  } | null,
): void {
  triggerOptionsForTests = options;
}

export function setMailWebhookNowForTests(now: number | null): void {
  nowForTests = now;
}

export function setMailWebhookScheduleForTests(enabled: boolean): void {
  scheduleFlush = enabled;
  if (!enabled && flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

export function resetMailWebhookDebounceForTests(): void {
  sqlForTests = null;
  notifyForTests = null;
  triggerOptionsForTests = null;
  nowForTests = null;
  scheduleFlush = true;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

function nowMs(): number {
  return nowForTests ?? Date.now();
}

function toMs(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function shouldNotify(): boolean {
  if (notifyForTests != null) return notifyForTests;
  return sqlForTests == null;
}

async function ensureDebounceRow(): Promise<void> {
  const sql = await db();
  await sql.query(
    `insert into mail_webhook_debounce (id) values ($1) on conflict (id) do nothing`,
    [DEBOUNCE_ID],
  );
}

async function readDebounceRow(): Promise<DebounceRow | null> {
  await ensureDebounceRow();
  const sql = await db();
  const rows = await sql.query<DebounceRow>(
    `select webhook_pending_since, webhook_due_at, last_webhook_sent_at, last_queued_at, last_payload_json, flush_lock_until
     from mail_webhook_debounce where id = $1`,
    [DEBOUNCE_ID],
  );
  return rows[0] ?? null;
}

function parsePayload(raw: string | null): MailroomActionWebhookPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MailroomActionWebhookPayload>;
    if (parsed && parsed.event === "mailroom_action" && parsed.actionType && parsed.accountId && parsed.queuedAt) {
      return {
        event: "mailroom_action",
        actionType: parsed.actionType,
        accountId: parsed.accountId,
        messageId: parsed.messageId ?? null,
        queuedAt: parsed.queuedAt,
        ...(parsed.actionId ? { actionId: parsed.actionId } : {}),
      };
    }
  } catch {
    // Fall through to the latest pending action.
  }
  return null;
}

async function latestPendingPayload(): Promise<MailroomActionWebhookPayload | null> {
  const sql = await db();
  const rows = await sql.query<{
    id: string;
    account_email: string;
    message_id: string | null;
    action_type: string;
    created_at: string | Date;
  }>(
    `select id, account_email, message_id, action_type, created_at
     from mail_actions where status = 'pending' order by created_at desc limit 1`,
  );
  const row = rows[0];
  if (!row) return null;
  const queuedAt = toMs(row.created_at);
  return {
    event: "mailroom_action",
    actionType: row.action_type,
    accountId: row.account_email,
    messageId: row.message_id,
    queuedAt: queuedAt != null ? iso(queuedAt) : new Date().toISOString(),
    actionId: row.id,
  };
}

function keepAlive(task: Promise<unknown>): void {
  void task.catch(() => undefined);
  void import("@vercel/functions")
    .then(({ waitUntil }) => {
      waitUntil(task);
    })
    .catch(() => undefined);
}

async function triggerWebhook(payload: MailroomActionWebhookPayload): Promise<MailroomActionsTriggerResult> {
  const { triggerMailroomActionsWebhook } = await import("./mail-actions-trigger.server.ts");
  return triggerMailroomActionsWebhook(payload, {
    now: nowMs(),
    fetchImpl: triggerOptionsForTests?.fetchImpl,
    env: triggerOptionsForTests?.env,
  });
}

/**
 * Record that Mailroom work is waiting, and push the durable debounce window.
 * A later request, sync poll, or scheduled flush sends one webhook for the burst.
 */
export async function noteMailroomWebhookPending(payload: MailroomActionWebhookPayload): Promise<void> {
  if (!shouldNotify()) return;
  const now = nowMs();
  const row = await readDebounceRow();
  const schedule = nextMailroomWebhookDueAt({
    now,
    pendingSince: toMs(row?.webhook_pending_since),
    lastSentAt: toMs(row?.last_webhook_sent_at),
  });
  const sql = await db();
  await sql.query(
    `update mail_webhook_debounce
     set webhook_pending_since = $2,
         webhook_due_at = $3,
         last_queued_at = $4,
         last_payload_json = $5
     where id = $1`,
    [DEBOUNCE_ID, iso(schedule.pendingSince), iso(schedule.dueAt), iso(now), JSON.stringify(payload)],
  );
  scheduleMailroomWebhookFlush();
}

/**
 * Send the Mailroom webhook when the debounce window and minimum interval allow it.
 * Failed or skipped sends leave the pending flag set so the next action or sync retries.
 */
export async function flushMailroomActionsWebhook(options?: { now?: number }): Promise<MailroomActionsTriggerResult | { triggered: false; reason: "idle" | "waiting" }> {
  if (!shouldNotify() && notifyForTests !== true) {
    return { triggered: false, reason: "idle" };
  }
  const now = options?.now ?? nowMs();
  const row = await readDebounceRow();
  const pendingSince = toMs(row?.webhook_pending_since);
  const dueAt = toMs(row?.webhook_due_at);
  const lastSentAt = toMs(row?.last_webhook_sent_at);
  const flushLockUntil = toMs(row?.flush_lock_until);
  if (pendingSince == null) return { triggered: false, reason: "idle" };
  if (!mailroomWebhookFlushReady({ now, pendingSince, dueAt, lastSentAt, flushLockUntil })) {
    return { triggered: false, reason: "waiting" };
  }

  const sql = await db();
  const claimed = await sql.query<DebounceRow>(
    `update mail_webhook_debounce
     set flush_lock_until = $2
     where id = $1
       and webhook_pending_since is not null
       and webhook_due_at is not null
       and webhook_due_at <= $3
       and (last_webhook_sent_at is null or last_webhook_sent_at <= $4)
       and (flush_lock_until is null or flush_lock_until <= $3)
     returning webhook_pending_since, webhook_due_at, last_webhook_sent_at, last_queued_at, last_payload_json, flush_lock_until`,
    [DEBOUNCE_ID, iso(now + MAILROOM_WEBHOOK_FLUSH_LOCK_MS), iso(now), iso(now - MAILROOM_WEBHOOK_MIN_INTERVAL_MS)],
  );
  const locked = claimed[0];
  if (!locked) return { triggered: false, reason: "waiting" };

  const queuedAtSnapshot = locked.last_queued_at;
  const payload = parsePayload(locked.last_payload_json) ?? (await latestPendingPayload());
  if (!payload) {
    await sql.query(
      `update mail_webhook_debounce
       set webhook_pending_since = null, webhook_due_at = null, last_payload_json = null, flush_lock_until = null
       where id = $1`,
      [DEBOUNCE_ID],
    );
    return { triggered: false, reason: "idle" };
  }

  const result = await triggerWebhook(payload);
  if (!result.triggered) {
    await sql.query(`update mail_webhook_debounce set flush_lock_until = null where id = $1`, [DEBOUNCE_ID]);
    return result;
  }

  await sql.query(
    `update mail_webhook_debounce
     set webhook_pending_since = case when last_queued_at is not distinct from $2 then null else webhook_pending_since end,
         webhook_due_at = case when last_queued_at is not distinct from $2 then null else webhook_due_at end,
         last_payload_json = case when last_queued_at is not distinct from $2 then null else last_payload_json end,
         last_webhook_sent_at = $3,
         flush_lock_until = null
     where id = $1`,
    [DEBOUNCE_ID, queuedAtSnapshot, iso(now)],
  );

  const after = await readDebounceRow();
  if (after?.webhook_pending_since) scheduleMailroomWebhookFlush();
  return result;
}

/** Arm a durable-friendly delayed flush. The timer is a hint; Postgres is the source of truth. */
export function scheduleMailroomWebhookFlush(): void {
  if (!shouldNotify() || !scheduleFlush) return;
  const work = (async () => {
    const row = await readDebounceRow();
    const dueAt = toMs(row?.webhook_due_at);
    if (dueAt == null) return;
    const delay = Math.max(0, dueAt - nowMs());
    if (flushTimer) clearTimeout(flushTimer);
    await new Promise<void>((resolve) => {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        resolve();
      }, delay);
    });
    await flushMailroomActionsWebhook();
    const after = await readDebounceRow();
    if (after?.webhook_pending_since) scheduleMailroomWebhookFlush();
  })();
  keepAlive(work);
}

/** Best-effort flush used by later requests and sync polls. Never throws. */
export function enqueueMailroomWebhookFlush(): void {
  if (!shouldNotify()) return;
  keepAlive(flushMailroomActionsWebhook().then(() => undefined));
}
