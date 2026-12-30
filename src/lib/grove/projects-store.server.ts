import type { Sql } from "../db.ts";
import {
  feedRevision,
  type ProjectFeed,
  type ProjectSyncPayload,
  type ProjectTrackerAccount,
  type ProjectTrackerBot,
  type ProjectTrackerHistory,
  type ProjectTrackerProject,
} from "./projects.ts";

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

  for (const bot of payload.bots) {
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

  for (const project of payload.projects) {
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

  for (const account of payload.accounts) {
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

  for (const item of payload.history) {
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
    payload.bots.map((bot) => bot.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_projects",
    payload.projects.map((project) => project.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_accounts",
    payload.accounts.map((account) => account.id),
  );
  await deleteMissing(
    sql,
    "project_tracker_history",
    payload.history.map((item) => item.id),
  );

  await sql.query(
    `insert into project_tracker_sync_state (id, synced_at, last_sweep_at, writer_bot_id)
     values (1, $1, $2, $3)
     on conflict (id) do update set
       synced_at = excluded.synced_at,
       last_sweep_at = excluded.last_sweep_at,
       writer_bot_id = excluded.writer_bot_id`,
    [payload.syncedAt, payload.lastSweepAt, payload.botId],
  );

  return {
    bots: payload.bots.length,
    projects: payload.projects.length,
    accounts: payload.accounts.length,
    history: payload.history.length,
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

function rowToBot(row: BotRow): ProjectTrackerBot {
  const bot: ProjectTrackerBot = {
    id: row.id,
    name: row.name,
    previousNames: stringList(row.previous_names),
    transcriptReadable: bool(row.transcript_readable),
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
  const bots = (await sql.query<BotRow>("select id, name, previous_names, transcript_readable, note from project_tracker_bots order by name, id")).map(
    rowToBot,
  );
  const projects = (
    await sql.query<ProjectRow>(
      `select id, name, owner_bot_id, collaborator_bot_ids, type, project_stages, project_stage, status,
              blocked, blockers, next_step, evidence, confidence, last_activity_at, last_checked_at
       from project_tracker_projects order by name, id`,
    )
  ).map(rowToProject);
  const accounts = (
    await sql.query<AccountRow>(
      `select id, type, service, handle_or_url, linked_project_ids, status, cost, trial_ends_at, renewal_at,
              acquired_at, auto_renew, notes
       from project_tracker_accounts order by service, id`,
    )
  ).map(rowToAccount);
  const history = (
    await sql.query<HistoryRow>(
      `select id, at, kind, project_id, account_id, bot_id, summary, notified, baseline
       from project_tracker_history order by at desc, id`,
    )
  ).map(rowToHistory);
  const syncedAt = iso(state?.synced_at ?? null);
  const lastSweepAt = iso(state?.last_sweep_at ?? null);
  return {
    ok: true,
    syncedAt,
    lastSweepAt,
    revision: feedRevision({ syncedAt, lastSweepAt, bots, projects, accounts, history }),
    bots,
    projects,
    accounts,
    history,
  };
}
