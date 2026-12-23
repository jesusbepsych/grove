export const LIVE_STATUS_STALE_RUN_MS = 25 * 60 * 1000;
export const LIVE_STATUS_POLL_MS = 12_000;
export const LIVE_STATUS_ARRIVAL_MS = 7_000;
export const LIVE_STATUS_ELAPSED_TICK_MS = 1_000;

export type BotLiveRunStatus = "running" | "idle";

export type BotLiveStatus = {
  botId: string;
  botName: string;
  status: BotLiveRunStatus;
  routineId: string | null;
  routineName: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  lastDispatchAt: string | null;
  updatedAt: string;
};

export type BotLiveStatusView = BotLiveStatus & {
  timedOut?: boolean;
};

export type BotLiveStatusWrite = {
  botId: string;
  botName: string | null;
  routineId: string | null;
  routineName: string | null;
  status: BotLiveRunStatus;
  at: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isoStamp(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function readBotLiveStatusWrite(input: unknown): BotLiveStatusWrite {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Body must be an object.");
  }
  const row = input as Record<string, unknown>;
  const botId = text(row.botId) || text(row.bot_id);
  if (!botId) throw new Error("botId is required.");
  const statusRaw = text(row.status).toLowerCase();
  if (statusRaw !== "running" && statusRaw !== "idle") {
    throw new Error('status must be "running" or "idle".');
  }
  const atRaw = row.at ?? row.startedAt ?? row.started_at ?? row.finishedAt ?? row.finished_at;
  const at = atRaw == null || atRaw === "" ? null : isoStamp(atRaw);
  if (atRaw != null && atRaw !== "" && !at) throw new Error("at must be an ISO timestamp.");
  return {
    botId,
    botName: text(row.botName) || text(row.bot_name) || null,
    routineId: text(row.routineId) || text(row.routine_id) || null,
    routineName: text(row.routineName) || text(row.routine_name) || null,
    status: statusRaw,
    at,
  };
}

export function isStaleLiveRun(
  status: Pick<BotLiveStatus, "status" | "startedAt">,
  nowMs: number,
  staleMs = LIVE_STATUS_STALE_RUN_MS,
): boolean {
  if (status.status !== "running" || !status.startedAt) return false;
  const started = Date.parse(status.startedAt);
  if (!Number.isFinite(started)) return false;
  return nowMs - started > staleMs;
}

export function effectiveLiveStatus(row: BotLiveStatus, nowMs: number): BotLiveStatusView {
  if (!isStaleLiveRun(row, nowMs)) return { ...row, timedOut: false };
  return { ...row, status: "idle", timedOut: true };
}

export function liveRunElapsedMs(startedAt: string | null | undefined, nowMs: number): number {
  if (!startedAt) return 0;
  const started = Date.parse(startedAt);
  if (!Number.isFinite(started)) return 0;
  return Math.max(0, nowMs - started);
}

export function liveRunElapsedLabel(startedAt: string | null | undefined, nowMs: number): string {
  const elapsed = liveRunElapsedMs(startedAt, nowMs);
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return `${Math.floor(elapsed / 1000)}s`;
  return `${minutes}m`;
}

export function liveRunQuestLabel(
  status: Pick<BotLiveStatusView, "routineName" | "startedAt">,
  nowMs: number,
): string {
  const elapsed = liveRunElapsedLabel(status.startedAt, nowMs);
  const routine = (status.routineName ?? "").trim();
  return routine ? `On a run: ${routine} · ${elapsed}` : `On a run · ${elapsed}`;
}

export function runningLiveStatuses(statuses: BotLiveStatusView[]): BotLiveStatusView[] {
  return statuses.filter((row) => row.status === "running");
}

export function homeLiveChipLabel(running: BotLiveStatusView[], nowMs: number): string | null {
  if (running.length === 0) return null;
  if (running.length === 1) {
    const bot = running[0]!;
    const name = bot.botName.trim() || bot.botId;
    return `${name} on a run · ${liveRunElapsedLabel(bot.startedAt, nowMs)}`;
  }
  return `${running.length} bots on a run`;
}

export function liveStatusByBotId(statuses: BotLiveStatusView[]): Record<string, BotLiveStatusView> {
  const map: Record<string, BotLiveStatusView> = {};
  for (const row of statuses) map[row.botId] = row;
  return map;
}

export function liveStatusArrivals(
  previous: BotLiveStatusView[] | null,
  next: BotLiveStatusView[],
): string[] {
  if (!previous) return [];
  const before = liveStatusByBotId(previous);
  const arrived: string[] = [];
  for (const row of next) {
    const prior = before[row.botId];
    if (!prior) {
      if (row.lastDispatchAt) arrived.push(row.botId);
      continue;
    }
    const finished = prior.status === "running" && row.status === "idle";
    const dispatchAdvanced =
      Boolean(row.lastDispatchAt) && row.lastDispatchAt !== prior.lastDispatchAt;
    if (finished || dispatchAdvanced) arrived.push(row.botId);
  }
  return arrived;
}

export function liveRunIsActive(status: BotLiveStatusView | null | undefined): boolean {
  return status?.status === "running";
}

export function poseWithLiveRun<T extends string>(base: T, running: boolean): T | "working" {
  return running ? "working" : base;
}
