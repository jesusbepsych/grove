import type { Sql } from "../db.ts";
import {
  MAIL_ACCOUNT_SEEDS,
  applyMailTriage,
  isKnownMailAccount,
  normalizeMailEmail,
  seedForEmail,
  type MailAccount,
  type MailAction,
  type MailActionInput,
  type MailActionStatus,
  type MailActionType,
  type MailMessage,
  type MailPersona,
  type MailState,
  type MailSyncPush,
} from "./mail.ts";
import { resolveMailCharacterName } from "./mail-character-name.ts";
import { enqueueMailroomWebhookFlush, noteMailroomWebhookPending, setMailWebhookSqlForTests } from "./mail-webhook-debounce.server.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setMailSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
  setMailWebhookSqlForTests(sql);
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

type AccountRow = {
  email: string;
  label: string;
  persona: string;
  connected: boolean;
  last_synced_at: string | Date | null;
  unread_count: number;
  updated_at: string | Date | null;
  display_name?: string | null;
};

type MessageRow = {
  id: string;
  account_email: string;
  external_id: string;
  thread_id: string | null;
  from_name: string | null;
  from_email: string | null;
  to_email: string | null;
  subject: string;
  snippet: string;
  body_text: string;
  received_at: string | Date;
  is_unread: boolean;
  is_starred: boolean;
  is_archived: boolean;
  updated_at: string | Date | null;
};

type ActionRow = {
  id: string;
  account_email: string;
  message_id: string | null;
  external_id: string | null;
  action_type: string;
  payload_json: string;
  status: string;
  created_at: string | Date;
  applied_at: string | Date | null;
};

function iso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function personaOf(value: string, email: string): MailPersona {
  if (value === "everyday" || value === "scholar" || value === "studio") return value;
  return seedForEmail(email)?.persona ?? "everyday";
}

function rowToAccount(row: AccountRow): MailAccount {
  const persona = personaOf(row.persona, row.email);
  return {
    email: row.email,
    label: row.label,
    persona,
    connected: row.connected === true,
    lastSyncedAt: iso(row.last_synced_at),
    unreadCount: Number(row.unread_count ?? 0),
    updatedAt: iso(row.updated_at),
    displayName: resolveMailCharacterName(persona, row.display_name),
  };
}

function rowToMessage(row: MessageRow): MailMessage {
  return {
    id: row.id,
    accountEmail: row.account_email,
    externalId: row.external_id,
    threadId: row.thread_id,
    fromName: row.from_name ?? "",
    fromEmail: row.from_email ?? "",
    toEmail: row.to_email ?? "",
    subject: row.subject ?? "",
    snippet: row.snippet ?? "",
    bodyText: row.body_text ?? "",
    receivedAt: iso(row.received_at) ?? new Date().toISOString(),
    isUnread: row.is_unread === true,
    isStarred: row.is_starred === true,
    isArchived: row.is_archived === true,
    updatedAt: iso(row.updated_at),
  };
}

function parsePayload(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Keep an empty payload if a stored row is malformed.
  }
  return {};
}

function rowToAction(row: ActionRow): MailAction {
  return {
    id: row.id,
    accountEmail: row.account_email,
    messageId: row.message_id,
    externalId: row.external_id,
    actionType: row.action_type as MailActionType,
    payload: parsePayload(row.payload_json),
    status: (row.status as MailActionStatus) || "pending",
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    appliedAt: iso(row.applied_at),
  };
}

export async function ensureMailAccounts(userId?: string): Promise<void> {
  const sql = await db();
  const ownerId = userId ?? (await ownerIdForWrite());
  for (const seed of MAIL_ACCOUNT_SEEDS) {
    await sql.query(
      `insert into mail_accounts (email, label, persona, connected, unread_count, updated_at, user_id)
       values ($1, $2, $3, false, 0, now(), $4)
       on conflict (email) do nothing`,
      [seed.email, seed.label, seed.persona, ownerId],
    );
  }
}

async function recomputeUnread(accountEmail: string): Promise<number> {
  const sql = await db();
  const rows = await sql.query<{ count: number }>(
    `select count(*)::int as count from mail_messages
     where account_email = $1 and is_unread = true and is_archived = false`,
    [accountEmail],
  );
  const unread = Number(rows[0]?.count ?? 0);
  await sql.query("update mail_accounts set unread_count = $2, updated_at = now() where email = $1", [accountEmail, unread]);
  return unread;
}

export async function readMailState(userId?: string): Promise<MailState> {
  if (userId) {
    const { claimGroveOwner } = await import("./grove-owner.server.ts");
    await claimGroveOwner(userId);
  }
  await ensureMailAccounts(userId);
  const sql = await db();
  const ownerParams = userId ? [userId] : [];
  const accounts = await sql.query<AccountRow>(
    `select email, label, persona, connected, last_synced_at, unread_count, updated_at, display_name from mail_accounts${
      userId ? " where user_id = $1" : ""
    }`,
    ownerParams,
  );
  accounts.sort((a, b) => MAIL_ACCOUNT_SEEDS.findIndex((seed) => seed.email === a.email) - MAIL_ACCOUNT_SEEDS.findIndex((seed) => seed.email === b.email));
  const messages = await sql.query<MessageRow>(
    `select id, account_email, external_id, thread_id, from_name, from_email, to_email, subject, snippet, body_text,
            received_at, is_unread, is_starred, is_archived, updated_at
     from mail_messages${userId ? " where user_id = $1" : ""}
     order by received_at desc`,
    ownerParams,
  );
  const pending = await sql.query<ActionRow>(
    `select id, account_email, message_id, external_id, action_type, payload_json, status, created_at, applied_at
     from mail_actions where status = 'pending'${userId ? " and user_id = $1" : ""} order by created_at asc`,
    ownerParams,
  );
  const pendingActions = pending.map(rowToAction);
  return {
    accounts: accounts.map(rowToAccount),
    messages: messages.map(rowToMessage),
    pendingActions,
    pendingActionCount: pendingActions.length,
  };
}

export async function renameMailCharacter(
  input: { persona: MailPersona; name: string | null },
  userId?: string,
): Promise<MailState> {
  if (userId) {
    const { claimGroveOwner } = await import("./grove-owner.server.ts");
    await claimGroveOwner(userId);
  }
  await ensureMailAccounts(userId);
  const sql = await db();
  const ownerId = userId ?? (await ownerIdForWrite());
  const seed = MAIL_ACCOUNT_SEEDS.find((item) => item.persona === input.persona);
  if (!seed) throw new Error("Unknown mail courier.");
  const rows = await sql.query<{ email: string }>(
    `update mail_accounts
     set display_name = $1, updated_at = now()
     where persona = $2${userId ? " and user_id = $3" : ""}
     returning email`,
    userId ? [input.name, input.persona, ownerId] : [input.name, input.persona],
  );
  if (rows.length === 0) throw new Error("Could not rename that courier.");
  return readMailState(userId);
}

async function queueOneMailAction(
  input: MailActionInput,
  userId: string | undefined,
  ownerId: string,
): Promise<string> {
  const sql = await db();
  const accountEmail = normalizeMailEmail(input.accountEmail);
  if (!isKnownMailAccount(accountEmail)) throw new Error("Unknown mail account.");

  let message: MessageRow | undefined;
  if (input.messageId) {
    const rows = await sql.query<MessageRow>(
      `select id, account_email, external_id, thread_id, from_name, from_email, to_email, subject, snippet, body_text,
              received_at, is_unread, is_starred, is_archived, updated_at
       from mail_messages where id = $1 and account_email = $2${userId ? " and user_id = $3" : ""}`,
      userId ? [input.messageId, accountEmail, userId] : [input.messageId, accountEmail],
    );
    message = rows[0];
    if (!message) throw new Error("That letter is no longer here.");
  }

  if (message && input.actionType !== "reply_draft" && input.actionType !== "sync_now") {
    const next = applyMailTriage(rowToMessage(message), input.actionType);
    await sql.query(
      `update mail_messages
       set is_unread = $3, is_starred = $4, is_archived = $5, updated_at = now()
       where id = $1 and account_email = $2${userId ? " and user_id = $6" : ""}`,
      userId
        ? [message.id, accountEmail, next.isUnread, next.isStarred, next.isArchived, userId]
        : [message.id, accountEmail, next.isUnread, next.isStarred, next.isArchived],
    );
    await recomputeUnread(accountEmail);
  }

  const actionId = crypto.randomUUID();
  await sql.query(
    `insert into mail_actions (id, account_email, message_id, external_id, action_type, payload_json, status, created_at, user_id)
     values ($1, $2, $3, $4, $5, $6, 'pending', now(), $7)`,
    [
      actionId,
      accountEmail,
      message?.id ?? null,
      message?.external_id ?? null,
      input.actionType,
      JSON.stringify(input.payload ?? {}),
      ownerId,
    ],
  );
  return actionId;
}

async function assertMailActionReady(input: MailActionInput, userId?: string): Promise<void> {
  const sql = await db();
  const accountEmail = normalizeMailEmail(input.accountEmail);
  if (!isKnownMailAccount(accountEmail)) throw new Error("Unknown mail account.");
  if (!input.messageId) return;
  const rows = await sql.query<{ id: string }>(
    `select id from mail_messages where id = $1 and account_email = $2${userId ? " and user_id = $3" : ""}`,
    userId ? [input.messageId, accountEmail, userId] : [input.messageId, accountEmail],
  );
  if (!rows[0]) throw new Error("That letter is no longer here.");
}

export async function queueMailActions(
  inputs: MailActionInput[],
  userId?: string,
): Promise<{ actions: MailAction[]; action: MailAction; state: MailState }> {
  if (inputs.length === 0) throw new Error("At least one mail action is required.");
  if (userId) {
    const { claimGroveOwner } = await import("./grove-owner.server.ts");
    await claimGroveOwner(userId);
  }
  await ensureMailAccounts(userId);
  for (const input of inputs) {
    await assertMailActionReady(input, userId);
  }
  const ownerId = userId ?? (await ownerIdForWrite());
  const actionIds: string[] = [];
  for (const input of inputs) {
    actionIds.push(await queueOneMailAction(input, userId, ownerId));
  }

  const state = await readMailState(userId);
  const actions = actionIds.map((actionId) => {
    const action = state.pendingActions.find((item) => item.id === actionId);
    if (!action) throw new Error("Could not queue that mail action.");
    return action;
  });
  const action = actions[actions.length - 1];
  if (!action) throw new Error("Could not queue that mail action.");
  await noteMailroomWebhookPending({
    event: "mailroom_action",
    actionType: action.actionType,
    accountId: action.accountEmail,
    messageId: action.messageId,
    queuedAt: action.createdAt,
    actionId: action.id,
  });
  return { actions, action, state };
}

export async function queueMailAction(
  input: MailActionInput,
  userId?: string,
): Promise<{ action: MailAction; state: MailState }> {
  const result = await queueMailActions([input], userId);
  return { action: result.action, state: result.state };
}

async function pendingFlagsFor(accountEmail: string, messageId: string, current: MessageRow): Promise<Partial<MailMessage>> {
  const sql = await db();
  const rows = await sql.query<ActionRow>(
    `select id, account_email, message_id, external_id, action_type, payload_json, status, created_at, applied_at
     from mail_actions
     where account_email = $1 and message_id = $2 and status = 'pending'
     order by created_at asc`,
    [accountEmail, messageId],
  );
  if (rows.length === 0) return {};
  let next = rowToMessage(current);
  for (const row of rows) {
    next = applyMailTriage(next, row.action_type as MailActionType);
  }
  return { isUnread: next.isUnread, isStarred: next.isStarred, isArchived: next.isArchived };
}

export async function applyMailSync(push: MailSyncPush): Promise<{ ok: true; pendingActions: MailAction[] }> {
  await ensureMailAccounts();
  const ownerId = await ownerIdForWrite();
  if (push.pullOnly) {
    const state = await readMailState();
    enqueueMailroomWebhookFlush();
    return { ok: true, pendingActions: state.pendingActions };
  }
  const sql = await db();
  const syncedAt = new Date().toISOString();

  for (const account of push.accounts) {
    const seed = seedForEmail(account.email);
    if (!seed) continue;
    await sql.query(
      `insert into mail_accounts (email, label, persona, connected, last_synced_at, unread_count, updated_at, user_id)
       values ($1, $2, $3, $4, $5, $6, now(), $7)
       on conflict (email) do update set
         label = excluded.label,
         persona = excluded.persona,
         connected = excluded.connected,
         last_synced_at = coalesce(excluded.last_synced_at, mail_accounts.last_synced_at, now()),
         user_id = case when mail_accounts.user_id = '' then excluded.user_id else mail_accounts.user_id end,
         updated_at = now()`,
      [
        account.email,
        account.label || seed.label,
        account.persona || seed.persona,
        account.connected !== false,
        account.lastSyncedAt || syncedAt,
        account.unreadCount ?? 0,
        ownerId,
      ],
    );
  }

  const touched = new Set<string>(push.accounts.map((account) => account.email));

  for (const message of push.messages) {
    const accountEmail = normalizeMailEmail(message.accountEmail);
    if (!isKnownMailAccount(accountEmail)) continue;
    touched.add(accountEmail);
    const existing = await sql.query<MessageRow>(
      `select id, account_email, external_id, thread_id, from_name, from_email, to_email, subject, snippet, body_text,
              received_at, is_unread, is_starred, is_archived, updated_at
       from mail_messages where account_email = $1 and external_id = $2`,
      [accountEmail, message.externalId],
    );
    const id = existing[0]?.id || message.id || `${accountEmail}:${message.externalId}`;
    const pending = existing[0] ? await pendingFlagsFor(accountEmail, existing[0].id, existing[0]) : {};
    const isUnread = pending.isUnread ?? message.isUnread ?? true;
    const isStarred = pending.isStarred ?? message.isStarred ?? false;
    const isArchived = pending.isArchived ?? message.isArchived ?? false;
    await sql.query(
      `insert into mail_messages (
         id, account_email, external_id, thread_id, from_name, from_email, to_email, subject, snippet, body_text,
         received_at, is_unread, is_starred, is_archived, updated_at, user_id
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14, now(), $15)
       on conflict (id) do update set
         thread_id = excluded.thread_id,
         from_name = excluded.from_name,
         from_email = excluded.from_email,
         to_email = excluded.to_email,
         subject = excluded.subject,
         snippet = excluded.snippet,
         body_text = excluded.body_text,
         received_at = excluded.received_at,
         is_unread = excluded.is_unread,
         is_starred = excluded.is_starred,
         is_archived = excluded.is_archived,
         user_id = case when mail_messages.user_id = '' then excluded.user_id else mail_messages.user_id end,
         updated_at = now()`,
      [
        id,
        accountEmail,
        message.externalId,
        message.threadId ?? null,
        message.fromName ?? null,
        message.fromEmail ?? null,
        message.toEmail ?? accountEmail,
        message.subject ?? "",
        message.snippet ?? "",
        message.bodyText ?? message.snippet ?? "",
        message.receivedAt || syncedAt,
        isUnread,
        isStarred,
        isArchived,
        ownerId,
      ],
    );
    await sql.query(
      "update mail_accounts set connected = true, last_synced_at = coalesce(last_synced_at, $2), updated_at = now() where email = $1",
      [accountEmail, message.receivedAt || syncedAt],
    );
  }

  for (const actionId of push.appliedActionIds) {
    await sql.query(
      "update mail_actions set status = 'applied', applied_at = now() where id = $1 and status = 'pending'",
      [actionId],
    );
  }

  if (push.messages.length > 0 || push.accounts.length > 0) {
    for (const email of touched) {
      await sql.query(
        "update mail_accounts set connected = true, last_synced_at = $2, updated_at = now() where email = $1",
        [email, syncedAt],
      );
    }
  }

  for (const seed of MAIL_ACCOUNT_SEEDS) {
    await recomputeUnread(seed.email);
  }

  const state = await readMailState();
  enqueueMailroomWebhookFlush();
  return { ok: true, pendingActions: state.pendingActions };
}
