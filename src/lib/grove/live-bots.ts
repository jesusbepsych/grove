import { personalityFor } from "./model.ts";
import {
  describeCron,
  isStandardWeeklyCron,
  normalizeCronSchedule,
  weeklyCronToSchedule,
} from "./cron-schedule.ts";
import { shownBotName } from "./bot-display-name.ts";
import { isExcludedBot } from "./excluded-bots.ts";
import { isManualOnlyBot, isManualRun } from "./routines-sync.ts";
import type { GrokBotsSnapshot } from "./routines-types.ts";
import type { Bot, BotRole, Report, Routine } from "./types.ts";

const ROLES: BotRole[] = ["research", "writing", "ops", "wellness", "creative"];

export function liveSnapshotReady(snapshot: Pick<GrokBotsSnapshot, "bots" | "lastSyncedAt"> | null | undefined): boolean {
  if (!snapshot) return false;
  return snapshot.bots.length > 0 || Boolean(snapshot.lastSyncedAt);
}

export function mapLiveBots(
  snapshot: GrokBotsSnapshot,
  options?: { showInternal?: boolean },
): Bot[] {
  const showInternal = options?.showInternal === true;
  return snapshot.bots
    .filter((bot) => bot.present && bot.connected && !isExcludedBot(bot.id, bot.name))
    .map((bot) => {
      const shownName = shownBotName(bot.name, bot.displayName);
      const routines = snapshot.routines
        .filter((routine) => routine.botId === bot.id && routine.present)
        .filter((routine) => showInternal || (!routine.internal && routine.showInGrove))
        .map((routine) => mapRoutine(routine));
      const manualOnly = isManualOnlyBot(snapshot.routines, bot.id);
      const allRuns = snapshot.runs.filter((run) => run.botId === bot.id);
      const runs = allRuns.filter((run) => (manualOnly ? isManualRun(run) : !isManualRun(run)));
      const messages = snapshot.messages.filter((message) => message.botId === bot.id);
      const pending = snapshot.actions.some(
        (action) =>
          (action.botId === bot.id || routines.some((routine) => routine.id === action.routineId)) &&
          (action.status === "pending" || action.status === "delivered"),
      );
      const reports = liveReports(shownName, runs, messages);
      const role = roleFor(bot.id);
      const extraManual = (snapshot.manualRuns ?? []).filter((row) => row.botId === bot.id);
      const manualFromRuns = allRuns.filter((run) => isManualRun(run));
      const manualRunCount = manualOnly
        ? extraManual.length > 0
          ? extraManual.reduce((sum, row) => sum + (row.count ?? 0), 0)
          : manualFromRuns.length
        : 0;
      const lastManualRunAt = manualOnly
        ? extraManual
            .map((row) => row.lastStartedAt)
            .filter((value): value is string => Boolean(value))
            .sort()
            .at(-1) ??
          manualFromRuns
            .map((run) => run.finishedAt || run.startedAt)
            .sort()
            .at(-1)
        : undefined;
      const visibleRunCount = snapshot.routines
        .filter((routine) => routine.botId === bot.id && routine.present && !routine.internal && routine.showInGrove)
        .reduce((sum, routine) => sum + (routine.runCount ?? 0), 0);
      return {
        id: bot.id,
        name: shownName,
        syncedName: bot.name,
        displayName: bot.displayName ?? null,
        grokId: bot.id,
        role,
        personality: personalityFor(role),
        createdAt: bot.firstSeenAt,
        interactions: Math.max(1, runs.length + messages.length),
        routines,
        reports,
        routinesCompleted: manualOnly ? manualRunCount : visibleRunCount,
        discontinued: false,
        live: true,
        connected: bot.connected,
        internal: bot.internal,
        lastRunStatus: manualOnly ? latestManualStatus(runs) : latestStatus(routines),
        pending,
        descriptor: bot.descriptor ?? null,
        manualRunCount,
        lastManualRunAt,
        manualOnly,
      } satisfies Bot;
    });
}

export function mapRoutine(routine: GrokBotsSnapshot["routines"][number]): Routine {
  const schedule = normalizeCronSchedule(routine.cron, routine.timezone);
  const weekly = weeklyCronToSchedule(schedule.cron);
  const paused = routine.state === "paused";
  return {
    id: routine.id,
    title: routine.name,
    days: weekly?.days ?? [],
    time: weekly?.time ?? "00:00",
    enabled: true,
    paused,
    promptPreview: routine.triggerKind === "cron" ? "" : describeCron(schedule.cron, schedule.timezone, routine.triggerKind),
    cron: schedule.cron || undefined,
    timezone: schedule.timezone,
    triggerKind: routine.triggerKind,
    scheduleLabel: describeCron(schedule.cron, schedule.timezone, routine.triggerKind),
    editableSchedule: routine.triggerKind === "cron" && isStandardWeeklyCron(schedule.cron),
    nextRunAt: routine.nextRunAt ?? undefined,
    lastRunAt: routine.lastRunAt ?? undefined,
    lastRunStatus: routine.lastRunStatus ?? undefined,
    runCount: routine.runCount,
    internal: routine.internal,
    showInGrove: routine.showInGrove,
    pendingActionId: routine.pendingActionId ?? undefined,
    live: true,
  };
}

function liveReports(
  botName: string,
  runs: GrokBotsSnapshot["runs"],
  messages: GrokBotsSnapshot["messages"],
): Report[] {
  const fromRuns = runs.map((run) => ({
    id: run.id,
    at: run.finishedAt || run.startedAt,
    summary: run.summary || (isManualRun(run) ? `${botName} had a manual session.` : routineRunSummary(botName, run.status)),
    detail: [run.triggerSource, run.status].filter(Boolean).join(" · "),
  }));
  const fromMessages = messages.map((message) => ({
    id: message.id,
    at: message.createdAt,
    summary: message.direction === "to_bot" ? `You wrote to ${botName}.` : `${botName} replied.`,
    detail: message.body,
  }));
  return [...fromRuns, ...fromMessages].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12);
}

export function routineRunSummary(botName: string, status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized === "success" || normalized === "ok" || normalized === "completed" || normalized === "succeeded") {
    return `${botName} completed a routine.`;
  }
  if (normalized === "failed" || normalized === "error" || normalized === "failure") {
    return `${botName} failed a routine.`;
  }
  if (normalized === "running" || normalized === "in_progress" || normalized === "started") {
    return `${botName} is running a routine.`;
  }
  return `${botName} ran a routine.`;
}

function latestStatus(routines: Routine[]): string | undefined {
  const dated = routines
    .filter((routine) => routine.lastRunAt)
    .sort((a, b) => ((a.lastRunAt ?? "") < (b.lastRunAt ?? "") ? 1 : -1));
  return dated[0]?.lastRunStatus;
}

function latestManualStatus(runs: GrokBotsSnapshot["runs"]): string | undefined {
  const dated = runs
    .filter((run) => isManualRun(run))
    .sort((a, b) => ((a.finishedAt || a.startedAt) < (b.finishedAt || b.startedAt) ? 1 : -1));
  return dated[0]?.status;
}

function roleFor(id: string): BotRole {
  const mix = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return ROLES[mix % ROLES.length]!;
}

export function actionStatusLabel(status: string): string {
  if (status === "pending") return "Queued";
  if (status === "delivered") return "Sent";
  if (status === "applied") return "Applied";
  if (status === "failed" || status === "expired") return "Failed";
  return status;
}
