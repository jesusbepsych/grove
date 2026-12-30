import { normalizeCronSchedule } from "./cron-schedule.ts";

export const DASHBOARD_BOT_ID = "0e771a4b-cbd5-4c2a-be76-d8ab8e7936bc";
export const DASHBOARD_BOT_NAME = "Dashboard PRODUCTION3";
export const INTERNAL_ROUTINE_IDS = [
  "grove-google-calendar-two-way-sync",
  "grove-manual-calendar-sync",
  "grove-bot-actions",
  "grove-routines-sync",
] as const;

export const BOT_ACTIONS = [
  "run_now",
  "pause",
  "resume",
  "update_schedule",
  "send_message",
  "sync_now",
  "needs_you_response",
] as const;

export const NEEDS_YOU_RESPONSES = ["confirm", "not_necessary"] as const;
export type NeedsYouResponseKind = (typeof NEEDS_YOU_RESPONSES)[number];
export const ACTION_STATUSES = ["pending", "delivered", "applied", "failed", "expired"] as const;
export const ROUTINE_STATES = ["enabled", "paused"] as const;
export const TRIGGER_KINDS = ["cron", "webhook", "event", "other"] as const;

export type BotActionName = (typeof BOT_ACTIONS)[number];
export type ActionStatus = (typeof ACTION_STATUSES)[number];
export type RoutineState = (typeof ROUTINE_STATES)[number];
export type TriggerKind = (typeof TRIGGER_KINDS)[number];

export type SyncBotInput = {
  id: string;
  name: string;
};

export type SyncRoutineInput = {
  id: string;
  botId: string;
  name: string;
  state: RoutineState;
  triggerKind: TriggerKind;
  cron?: string;
  timezone?: string;
  scheduleJson?: string;
  nextRunAt?: string;
  lastRunStatus?: string;
  lastRunAt?: string;
};

export type SyncRunInput = {
  id: string;
  routineId: string;
  botId: string;
  status: string;
  startedAt: string;
  finishedAt?: string;
  triggerSource?: string;
  actionId?: string;
  summary?: string;
};

export type AckAction = {
  id: string;
  status: "applied" | "failed";
  resultText?: string;
  error?: string;
};

export type SyncMessageInput = {
  id: string;
  botId: string;
  actionId?: string;
  direction: "from_bot";
  body: string;
  createdAt?: string;
};

export type RoutinesPush = {
  syncedAt: string;
  bots: SyncBotInput[];
  routines: SyncRoutineInput[];
  runs: SyncRunInput[];
  ackActions: AckAction[];
  messages: SyncMessageInput[];
};

export type PendingBotAction = {
  id: string;
  action: BotActionName;
  botId: string | null;
  routineId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

export function isInternalBot(id: string, name: string): boolean {
  return id === DASHBOARD_BOT_ID || name.trim() === DASHBOARD_BOT_NAME;
}

export function isInternalRoutine(id: string, botId: string, botName = ""): boolean {
  return (INTERNAL_ROUTINE_IDS as readonly string[]).includes(id) || isInternalBot(botId, botName);
}

export function readRoutinesPush(input: unknown): RoutinesPush {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Sync body must be an object.");
  }
  const body = input as Record<string, unknown>;
  const syncedAt = text(body.syncedAt) || text(body.synced_at);
  if (!syncedAt) throw new Error("syncedAt is required.");
  const bots = Array.isArray(body.bots) ? body.bots.map(readBot) : [];
  const routines = Array.isArray(body.routines) ? body.routines.map(readRoutine) : [];
  const runs = Array.isArray(body.runs) ? body.runs.map(readRun) : [];
  const ackActions = Array.isArray(body.ackActions)
    ? body.ackActions.map(readAck)
    : Array.isArray(body.ack_actions)
      ? body.ack_actions.map(readAck)
      : [];
  const messages = Array.isArray(body.messages) ? body.messages.map(readMessage).filter(Boolean) as SyncMessageInput[] : [];
  if (bots.length > 250 || routines.length > 1000 || runs.length > 2000 || ackActions.length > 500 || messages.length > 500) {
    throw new Error("Sync payload is too large.");
  }
  return { syncedAt, bots, routines, runs, ackActions, messages };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readBot(value: unknown): SyncBotInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid bot.");
  const row = value as Record<string, unknown>;
  const id = text(row.id);
  const name = text(row.name) || id;
  if (!id) throw new Error("Bot id is required.");
  return { id, name };
}

function readRoutine(value: unknown): SyncRoutineInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid routine.");
  const row = value as Record<string, unknown>;
  const id = text(row.id);
  const botId = text(row.botId) || text(row.bot_id);
  const name = text(row.name) || id;
  if (!id || !botId) throw new Error("Routine id and bot id are required.");
  const stateRaw = text(row.state) || (row.paused === true ? "paused" : "enabled");
  const state: RoutineState = stateRaw === "paused" ? "paused" : "enabled";
  const nestedLastRun = asRecord(row.lastRun) ?? asRecord(row.last_run);
  const rawCron = text(row.cron);
  const explicitTimezone = text(row.timezone) || text(row.timeZone) || undefined;
  const schedule = normalizeCronSchedule(rawCron, explicitTimezone);
  const triggerRaw = text(row.triggerKind) || text(row.trigger_kind) || (schedule.cron ? "cron" : "other");
  const triggerKind: TriggerKind = (TRIGGER_KINDS as readonly string[]).includes(triggerRaw)
    ? (triggerRaw as TriggerKind)
    : "other";
  const scheduleJson = row.scheduleJson ?? row.schedule_json ?? row.schedule;
  const lastRunStatus = normalizeRunStatus(
    text(row.lastRunStatus) ||
      text(row.last_run_status) ||
      text(nestedLastRun?.status) ||
      text(nestedLastRun?.lastRunStatus),
  );
  const lastRunAt = isoStamp(
    text(row.lastRunAt) ||
      text(row.last_run_at) ||
      text(nestedLastRun?.at) ||
      text(nestedLastRun?.startedAt) ||
      text(nestedLastRun?.started_at) ||
      text(nestedLastRun?.finishedAt) ||
      text(nestedLastRun?.finished_at),
  );
  return {
    id,
    botId,
    name,
    state,
    triggerKind,
    cron: schedule.cron || undefined,
    timezone: schedule.timezone,
    scheduleJson: typeof scheduleJson === "string" ? scheduleJson : scheduleJson ? JSON.stringify(scheduleJson) : undefined,
    nextRunAt: text(row.nextRunAt) || text(row.next_run_at) || undefined,
    lastRunStatus: lastRunStatus || undefined,
    lastRunAt,
  };
}

export function normalizeRunStatus(status: string): string {
  const value = status.trim();
  if (!value) return "";
  if (value.toLowerCase() === "succeeded") return "success";
  return value;
}

export function isManualRun(run: {
  routineId?: string | null;
  routine_id?: string | null;
  triggerSource?: string | null;
  trigger_source?: string | null;
}): boolean {
  const routineId = (run.routineId || run.routine_id || "").trim();
  const trigger = (run.triggerSource || run.trigger_source || "").trim();
  return trigger === "manual_chat" || routineId.startsWith("manual:");
}

export function manualRoutineId(botId: string): string {
  return `manual:${botId}`;
}

/** A scheduled routine Grove actually shows: present, not internal, and not hidden. */
export function isVisibleNonInternalRoutine(routine: {
  botId?: string | null;
  bot_id?: string | null;
  present?: boolean | null;
  internal?: boolean | null;
  showInGrove?: boolean | null;
  show_in_grove?: boolean | null;
}): boolean {
  if (routine.present === false) return false;
  if (routine.internal === true) return false;
  if (routine.showInGrove === false || routine.show_in_grove === false) return false;
  return true;
}

export function botHasVisibleNonInternalRoutine(
  routines: Array<{
    botId?: string | null;
    bot_id?: string | null;
    present?: boolean | null;
    internal?: boolean | null;
    showInGrove?: boolean | null;
    show_in_grove?: boolean | null;
  }>,
  botId: string,
): boolean {
  return routines.some((routine) => {
    const id = (routine.botId || routine.bot_id || "").trim();
    return id === botId && isVisibleNonInternalRoutine(routine);
  });
}

/** Routine bots have at least one visible scheduled routine; everyone else is manual-only. */
export function isManualOnlyBot(
  routines: Array<{
    botId?: string | null;
    bot_id?: string | null;
    present?: boolean | null;
    internal?: boolean | null;
    showInGrove?: boolean | null;
    show_in_grove?: boolean | null;
  }>,
  botId: string,
): boolean {
  return !botHasVisibleNonInternalRoutine(routines, botId);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isoStamp(value: string): string | undefined {
  if (!value) return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function readRun(value: unknown): SyncRunInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid run.");
  const row = value as Record<string, unknown>;
  const routineId = text(row.routineId) || text(row.routine_id);
  const botId = text(row.botId) || text(row.bot_id);
  const startedAt = text(row.startedAt) || text(row.started_at);
  const status = normalizeRunStatus(text(row.status) || "unknown") || "unknown";
  if (!routineId || !botId || !startedAt) throw new Error("Run needs routine id, bot id, and startedAt.");
  const id = text(row.id) || `${routineId}:${startedAt}`;
  return {
    id,
    routineId,
    botId,
    status,
    startedAt,
    finishedAt: text(row.finishedAt) || text(row.finished_at) || undefined,
    triggerSource: text(row.triggerSource) || text(row.trigger_source) || undefined,
    actionId: text(row.actionId) || text(row.action_id) || undefined,
    summary: text(row.summary) || undefined,
  };
}

function readAck(value: unknown): AckAction {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid action ack.");
  const row = value as Record<string, unknown>;
  const id = text(row.id);
  const status = text(row.status);
  if (!id || (status !== "applied" && status !== "failed")) throw new Error("Action ack needs id and status.");
  return {
    id,
    status,
    resultText: text(row.resultText) || text(row.result_text) || text(row.result) || undefined,
    error: text(row.error) || text(row.errorMessage) || text(row.error_message) || undefined,
  };
}

function readMessage(value: unknown): SyncMessageInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid message.");
  const row = value as Record<string, unknown>;
  const direction = text(row.direction) || "from_bot";
  if (direction !== "from_bot") return null;
  const botId = text(row.botId) || text(row.bot_id);
  const body = text(row.body) || text(row.text);
  if (!botId || !body) throw new Error("Message needs bot id and body.");
  return {
    id: text(row.id) || crypto.randomUUID(),
    botId,
    actionId: text(row.actionId) || text(row.action_id) || undefined,
    direction: "from_bot",
    body,
    createdAt: text(row.createdAt) || text(row.created_at) || undefined,
  };
}

export function parseActionPayload(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    return {};
  } catch {
    return {};
  }
}
