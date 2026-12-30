import type { Sql } from "../db.ts";
import { shownBotName } from "./bot-display-name.ts";
import { isExcludedBot } from "./excluded-bots.ts";
import {
  feedRevision,
  filterExcludedProjectSync,
  findNeedsYouBlocker,
  type NeedsYouResponseKind,
  type NeedsYouResponseState,
  type ProjectFeed,
  type ProjectSyncPayload,
  type ProjectTrackerAccount,
  type ProjectTrackerBot,
  type ProjectTrackerHistory,
  type ProjectTrackerProject,
} from "./projects.ts";
import type { AckAction } from "./routines-sync.ts";

let sqlForTests: Sql | null = null;

export function setProjectSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

function iso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : String(value);
}

function dateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value);
  return raw ? raw.slice(0, 10) : null;
}

function bool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1 || value === "1";
}

function jsonOf(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

function stringList(value: unknown): string[] {
  const parsed = jsonOf(value);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
}

async function deleteMissing(sql: Sql, table: string, ids: string[]): Promise<void> {
  const existing = await sql.query<{ id: string }>(`select id from ${table}`);
  const keep = new Set(ids);
  for (const row of existing) {
    if (!keep.has(row.id)) await sql.query(`delete from ${table} where id = $1`, [row.id]);
  }
}

export async function applyProjectSync(payload: ProjectSyncPayload): Promise<{
  bots: number;
  projects: number;
  accounts: number;
  history: number;
}> {
  const sql = await db();
  const filtered = filterExcludedProjectSync(payload);

  for (const bot of filtered.bots) {
    await sql.query(
      `insert into project_tracker_bots (id, name, previous_names, transcript_readable, note, updated_at)
       values ($1, $2, $3::jsonb, $4, $5, now())
       on conflict (id) do update set
         name = excluded.name,
         previous_names = excluded.previous_names,
         transcript_readable = excluded.transcript_readable,
         note = excluded.note,
         updated_at = now()`,
      [bot.id, bot.name, JSON.stringify(bot.previousNames), bot.transcriptReadable, bot.note ?? null],
    );
  }

  for (const project of filtered.projects) {
    await sql.query(
      `insert into project_tracker_projects (
         id, name, owner_bot_id, collaborator_bot_ids, type, project_stages, project_stage, status,
         blocked, blockers, next_step, evidence, confidence, last_activity_at, last_checked_at, updated_at
       ) values ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15, now())
       on conflict (id) do update set
         name = excluded.name,
         owner_bot_id = excluded.owner_bot_id,
         collaborator_bot_ids = excluded.collaborator_bot_ids,
         type = excluded.type,
         project_stages = excluded.project_stages,
         project_stage = excluded.project_stage,
         status = excluded.status,
         blocked = excluded.blocked,
         blockers = excluded.blockers,
         next_step = excluded.next_step,
         evidence = excluded.evidence,
         confidence = excluded.confidence,
         last_activity_at = excluded.last_activity_at,
         last_checked_at = excluded.last_checked_at,
         updated_at = now()`,
      [
        project.id,
        project.name,
        project.ownerBotId,
        JSON.stringify(project.collaboratorBotIds),
        project.type,
        JSON.stringify(project.projectStages),
        project.projectStage,
        project.status,
        project.blocked,
        JSON.stringify(project.blockers),
        project.nextStep,
        project.evidence,
        project.confidence,
        project.lastActivityAt,
        project.lastCheckedAt,
      ],
    );
  }

  for (const account of filtered.accounts) {
    await sql.query(
      `insert into project_tracker_accounts (
         id, type, service, handle_or_url, linked_project_ids, status, cost, trial_ends_at, renewal_at,
         acquired_at, auto_renew, notes, updated_at
       ) values ($1,$2,$3,$4,$5::jsonb,$6,$7::jsonb,$8,$9,$10,$11,$12, now())
       on conflict (id) do update set
         type = excluded.type,
         service = excluded.service,
         handle_or_url = excluded.handle_or_url,
         linked_project_ids = excluded.linked_project_ids,
         status = excluded.status,
         cost = excluded.cost,
         trial_ends_at = excluded.trial_ends_at,
         renewal_at = excluded.renewal_at,
         acquired_at = excluded.acquired_at,
         auto_renew = excluded.auto_renew,
         notes = excluded.notes,
         updated_at = now()`,
      [
        account.id,
        account.type,
        account.service,
        account.handleOrUrl,
        JSON.stringify(account.linkedProjectIds),
        account.status,
        account.cost ? JSON.stringify(account.cost) : null,
        account.trialEndsAt,
        account.renewalAt,
        account.acquiredAt,
        account.autoRenew,
        account.notes,
      ],
    );
  }

  for (const item of filtered.history) {
    await sql.query(
      `insert into project_tracker_history (
         id, at, kind, project_id, account_id, bot_id, summary, notified, baseline
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (id) do update set
         at = excluded.at,
         kind = excluded.kind,
         project_id = excluded.project_id,
         account_id = excluded.account_id,
         bot_id = excluded.bot_id,
         summary = excluded.summary,
         notified = excluded.notified,
         baseline = excluded.baseline`,
      [
        item.id,
        item.at,
        item.kind,
        item.projectId,
        item.accountId,
        item.botId,
        item.summary,
        item.notified,
        item.baseline,
      ],
    );
  }

  await deleteMissing(
    sql,
    "project_tracker_bots",
    filtered.bots.map((bot) => bot.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_projects",
    filtered.projects.map((project) => project.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_accounts",
    filtered.accounts.map((account) => account.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_history",
    filtered.history.map((item) => item.id),
  );

  await sql.query("delete from project_needs_you_state where kind = 'dismissed'");
  await pruneAnsweredNeedsYou(filtered.projects);
  await purgeExcludedProjectRows();

  await sql.query(
    `insert into project_tracker_sync_state (id, synced_at, last_sweep_at, writer_bot_id)
     values (1, $1, $2, $3)
     on conflict (id) do update set
       synced_at = excluded.synced_at,
       last_sweep_at = excluded.last_sweep_at,
       writer_bot_id = excluded.writer_bot_id`,
    [filtered.syncedAt, filtered.lastSweepAt, filtered.botId],
  );

  return {
    bots: filtered.bots.length,
    projects: filtered.projects.length,
    accounts: filtered.accounts.length,
    history: filtered.history.length,
  };
}

type BotRow = {
  id: string;
  name: string;
  previous_names: unknown;
  transcript_readable: unknown;
  note: string | null;
};

type ProjectRow = {
  id: string;
  name: string;
  owner_bot_id: string;
  collaborator_bot_ids: unknown;
  type: string;
  project_stages: unknown;
  project_stage: string;
  status: string;
  blocked: unknown;
  blockers: unknown;
  next_step: string | null;
  evidence: string | null;
  confidence: string;
  last_activity_at: string | Date | null;
  last_checked_at: string | Date | null;
};

type AccountRow = {
  id: string;
  type: string;
  service: string;
  handle_or_url: string | null;
  linked_project_ids: unknown;
  status: string;
  cost: unknown;
  trial_ends_at: string | Date | null;
  renewal_at: string | Date | null;
  acquired_at: string | Date | null;
  auto_renew: unknown;
  notes: string | null;
};

type HistoryRow = {
  id: string;
  at: string | Date;
  kind: string;
  project_id: string | null;
  account_id: string | null;
  bot_id: string | null;
  summary: string;
  notified: unknown;
  baseline: unknown;
};

function rowToBot(row: BotRow, displayName?: string | null): ProjectTrackerBot {
  const bot: ProjectTrackerBot = {
    id: row.id,
    name: shownBotName(row.name, displayName),
    previousNames: stringList(row.previous_names),
    transcriptReadable: bool(row.transcript_readable),
    syncedName: row.name,
    displayName: displayName ?? null,
  };
  if (row.note) bot.note = row.note;
  return bot;
}

function rowToProject(row: ProjectRow): ProjectTrackerProject {
  const blockers = jsonOf(row.blockers);
  return {
    id: row.id,
    name: row.name,
    ownerBotId: row.owner_bot_id,
    collaboratorBotIds: stringList(row.collaborator_bot_ids),
    type: row.type as ProjectTrackerProject["type"],
    projectStages: stringList(row.project_stages),
    projectStage: row.project_stage,
    status: row.status as ProjectTrackerProject["status"],
    blocked: bool(row.blocked),
    blockers: Array.isArray(blockers) ? (blockers as ProjectTrackerProject["blockers"]) : [],
    nextStep: row.next_step,
    evidence: row.evidence ?? "",
    confidence: row.confidence as ProjectTrackerProject["confidence"],
    lastActivityAt: iso(row.last_activity_at) ?? "",
    lastCheckedAt: iso(row.last_checked_at) ?? "",
  };
}

function rowToAccount(row: AccountRow): ProjectTrackerAccount {
  const cost = jsonOf(row.cost);
  return {
    id: row.id,
    type: row.type as ProjectTrackerAccount["type"],
    service: row.service,
    handleOrUrl: row.handle_or_url,
    linkedProjectIds: stringList(row.linked_project_ids),
    status: row.status as ProjectTrackerAccount["status"],
    cost: cost && typeof cost === "object" ? (cost as ProjectTrackerAccount["cost"]) : null,
    trialEndsAt: dateOnly(row.trial_ends_at),
    renewalAt: dateOnly(row.renewal_at),
    acquiredAt: dateOnly(row.acquired_at),
    autoRenew: row.auto_renew == null ? null : bool(row.auto_renew),
    notes: row.notes,
  };
}

function rowToHistory(row: HistoryRow): ProjectTrackerHistory {
  return {
    id: row.id,
    at: iso(row.at) ?? "",
    kind: row.kind as ProjectTrackerHistory["kind"],
    projectId: row.project_id,
    accountId: row.account_id,
    botId: row.bot_id,
    summary: row.summary,
    notified: bool(row.notified),
    baseline: bool(row.baseline),
  };
}

export async function readProjectFeed(): Promise<ProjectFeed> {
  const sql = await db();
  const state = (
    await sql.query<{ synced_at: string | Date | null; last_sweep_at: string | Date | null }>(
      "select synced_at, last_sweep_at from project_tracker_sync_state where id = 1",
    )
  )[0];
  const overrides = await readDisplayNameOverrides(sql);
  const bots = (await sql.query<BotRow>("select id, name, previous_names, transcript_readable, note from project_tracker_bots order by name, id"))
    .filter((row) => !isExcludedBot(row.id, row.name))
    .map((row) => rowToBot(row, overrides.get(row.id) ?? null));
  const projects = (
    await sql.query<ProjectRow>(
      `select id, name, owner_bot_id, collaborator_bot_ids, type, project_stages, project_stage, status,
              blocked, blockers, next_step, evidence, confidence, last_activity_at, last_checked_at
       from project_tracker_projects order by name, id`,
    )
  )
    .map(rowToProject)
    .filter((project) => !isExcludedBot(project.ownerBotId));
  const keptProjects = new Set(projects.map((project) => project.id));
  const accounts = (
    await sql.query<AccountRow>(
      `select id, type, service, handle_or_url, linked_project_ids, status, cost, trial_ends_at, renewal_at,
              acquired_at, auto_renew, notes
       from project_tracker_accounts order by service, id`,
    )
  ).map((row) => {
    const account = rowToAccount(row);
    return { ...account, linkedProjectIds: account.linkedProjectIds.filter((id) => keptProjects.has(id)) };
  });
  const history = (
    await sql.query<HistoryRow>(
      `select id, at, kind, project_id, account_id, bot_id, summary, notified, baseline
       from project_tracker_history order by at desc, id`,
    )
  )
    .map(rowToHistory)
    .filter((item) => {
      if (item.botId && isExcludedBot(item.botId)) return false;
      if (item.projectId && !keptProjects.has(item.projectId)) return false;
      return true;
    });
  const needsYouResponses = await readNeedsYouState(sql);
  const syncedAt = iso(state?.synced_at ?? null);
  const lastSweepAt = iso(state?.last_sweep_at ?? null);
  return {
    ok: true,
    syncedAt,
    lastSweepAt,
    revision: feedRevision({ syncedAt, lastSweepAt, bots, projects, accounts, history, needsYouResponses }),
    bots,
    projects,
    accounts,
    history,
    needsYouResponses,
  };
}

async function readDisplayNameOverrides(sql: Sql): Promise<Map<string, string>> {
  try {
    const rows = await sql.query<{ id: string; display_name: string | null }>(
      "select id, display_name from grok_bots where display_name is not null",
    );
    return new Map(rows.filter((row) => row.display_name?.trim()).map((row) => [row.id, row.display_name!.trim()]));
  } catch {
    return new Map();
  }
}

type NeedsYouRow = {
  blocker_id: string;
  project_id: string;
  bot_id: string;
  project_name: string;
  blocker_text: string;
  kind: string;
  response: string | null;
  action_id: string | null;
  status: string;
  error_message: string | null;
  requested_at: string | Date;
};

async function readNeedsYouState(sql: Sql): Promise<NeedsYouResponseState[]> {
  try {
    const rows = await sql.query<NeedsYouRow>(
      `select blocker_id, project_id, bot_id, project_name, blocker_text, kind, response, action_id, status, error_message, requested_at
       from project_needs_you_state order by requested_at, blocker_id`,
    );
    return rows.map((row) => ({
      blockerId: row.blocker_id,
      projectId: row.project_id,
      botId: row.bot_id,
      projectName: row.project_name,
      blockerText: row.blocker_text,
      kind: row.kind === "answered" ? "answered" : "dismissed",
      response: row.response === "confirm" || row.response === "not_necessary" ? row.response : null,
      actionId: row.action_id,
      status: row.status,
      error: row.error_message,
      requestedAt: iso(row.requested_at) ?? "",
    }));
  } catch {
    return [];
  }
}

async function pruneAnsweredNeedsYou(projects: ProjectTrackerProject[]): Promise<void> {
  const sql = await db();
  const open = new Map<string, string>();
  for (const project of projects) {
    for (const blocker of project.blockers) {
      if (blocker.needsJesus && blocker.resolvedAt == null) open.set(blocker.id, blocker.summary);
    }
  }
  const rows = await sql.query<{ blocker_id: string; blocker_text: string; kind: string }>(
    "select blocker_id, blocker_text, kind from project_needs_you_state where kind = 'answered'",
  );
  for (const row of rows) {
    const current = open.get(row.blocker_id);
    if (!current || current !== row.blocker_text) {
      await sql.query("delete from project_needs_you_state where blocker_id = $1", [row.blocker_id]);
    }
  }
}

async function purgeExcludedProjectRows(): Promise<void> {
  const sql = await db();
  const bots = await sql.query<{ id: string; name: string }>("select id, name from project_tracker_bots");
  const excluded = bots.filter((bot) => isExcludedBot(bot.id, bot.name)).map((bot) => bot.id);
  for (const id of ["0e007f9c-a22a-4303-8c14-a0089a4526b9", "3080200e-c9e9-4992-97c5-7783f0d7e997", ...excluded]) {
    const projects = await sql.query<{ id: string }>("select id from project_tracker_projects where owner_bot_id = $1", [id]);
    for (const project of projects) {
      await sql.query("delete from project_tracker_history where project_id = $1", [project.id]);
      await sql.query("delete from project_needs_you_state where project_id = $1", [project.id]);
    }
    await sql.query("delete from project_tracker_history where bot_id = $1", [id]);
    await sql.query("delete from project_tracker_projects where owner_bot_id = $1", [id]);
    await sql.query("delete from project_tracker_bots where id = $1", [id]);
  }
}

export async function dismissNeedsYou(blockerId: string): Promise<void> {
  const feed = await readProjectFeed();
  const found = findNeedsYouBlocker(feed, blockerId);
  if (!found) throw new Error("That Needs you item is no longer open.");
  const sql = await db();
  await sql.query(
    `insert into project_needs_you_state (
       blocker_id, project_id, bot_id, project_name, blocker_text, kind, response, action_id, status, error_message, requested_at, updated_at
     ) values ($1,$2,$3,$4,$5,'dismissed',null,null,'dismissed',null,now(),now())
     on conflict (blocker_id) do update set
       project_id = excluded.project_id,
       bot_id = excluded.bot_id,
       project_name = excluded.project_name,
       blocker_text = excluded.blocker_text,
       kind = 'dismissed',
       response = null,
       action_id = null,
       status = 'dismissed',
       error_message = null,
       requested_at = now(),
       updated_at = now()`,
    [found.blocker.id, found.project.id, found.project.ownerBotId, found.project.name, found.blocker.summary],
  );
}

export async function respondNeedsYou(input: {
  blockerId: string;
  response: NeedsYouResponseKind;
  createdBy: string;
}): Promise<{ actionId: string }> {
  const feed = await readProjectFeed();
  const found = findNeedsYouBlocker(feed, input.blockerId);
  if (!found) throw new Error("That Needs you item is no longer open.");
  const requestedAt = new Date().toISOString();
  const { queueBotAction } = await import("./routines-store.server.ts");
  const { actionId } = await queueBotAction({
    action: "needs_you_response",
    botId: found.project.ownerBotId,
    payload: {
      projectId: found.project.id,
      projectName: found.project.name,
      blockerId: found.blocker.id,
      blockerText: found.blocker.summary,
      response: input.response,
      requestedAt,
    },
    createdBy: input.createdBy,
  });
  const sql = await db();
  await sql.query(
    `insert into project_needs_you_state (
       blocker_id, project_id, bot_id, project_name, blocker_text, kind, response, action_id, status, error_message, requested_at, updated_at
     ) values ($1,$2,$3,$4,$5,'answered',$6,$7,'pending',null,$8,now())
     on conflict (blocker_id) do update set
       project_id = excluded.project_id,
       bot_id = excluded.bot_id,
       project_name = excluded.project_name,
       blocker_text = excluded.blocker_text,
       kind = 'answered',
       response = excluded.response,
       action_id = excluded.action_id,
       status = 'pending',
       error_message = null,
       requested_at = excluded.requested_at,
       updated_at = now()`,
    [
      found.blocker.id,
      found.project.id,
      found.project.ownerBotId,
      found.project.name,
      found.blocker.summary,
      input.response,
      actionId,
      requestedAt,
    ],
  );
  return { actionId };
}

export async function markNeedsYouDelivered(actionIds: string[]): Promise<void> {
  if (actionIds.length === 0) return;
  const sql = await db();
  try {
    for (const actionId of actionIds) {
      await sql.query(
        "update project_needs_you_state set status = 'delivered', updated_at = now() where action_id = $1 and status = 'pending'",
        [actionId],
      );
    }
  } catch {
    // Projects tables may not exist in older routine-only test databases.
  }
}

export async function applyNeedsYouAck(ack: AckAction): Promise<void> {
  const sql = await db();
  try {
    if (ack.status === "failed") {
      await sql.query(
        `update project_needs_you_state
         set status = 'failed', error_message = $2, updated_at = now()
         where action_id = $1 and kind = 'answered'`,
        [ack.id, ack.error ?? "The Grok Bot could not apply this action."],
      );
    } else {
      await sql.query(
        `update project_needs_you_state
         set status = 'applied', error_message = null, updated_at = now()
         where action_id = $1 and kind = 'answered'`,
        [ack.id],
      );
    }
  } catch {
    // Projects tables may not exist in older routine-only test databases.
  }
}
