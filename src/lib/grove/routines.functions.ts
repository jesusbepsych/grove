import { createServerFn } from "@tanstack/react-start";
import { BOT_DESCRIPTOR_MAX, normalizeBotDescriptor } from "./bot-descriptor";
import { BOT_DISPLAY_NAME_MAX, normalizeBotDisplayName } from "./bot-display-name";
import { asRecord, text } from "./google-calendar";
import { BOT_ACTIONS, type BotActionName } from "./routines-sync";
import type { BotActionsTriggerResult } from "./bot-actions-trigger";
import type { GrokBotsSnapshot, JsonValue } from "./routines-types";

export type GrokBotsLoadResult = GrokBotsSnapshot & { ok: true };

function readAction(input: unknown): BotActionName {
  const action = text(asRecord(input)?.action);
  if (!(BOT_ACTIONS as readonly string[]).includes(action)) throw new Error("Unknown bot action.");
  return action as BotActionName;
}

export const loadGrokBots = createServerFn({ method: "POST" }).handler(async (): Promise<GrokBotsLoadResult> => {
  const { requireCalendarViewer } = await import("./calendar-viewer.server");
  const userId = await requireCalendarViewer();
  const { claimCalendarOwner } = await import("./calendar-store.server");
  await claimCalendarOwner(userId);
  const { readGrokBotsSnapshot } = await import("./routines-store.server");
  const snapshot = await readGrokBotsSnapshot();
  return { ok: true, ...snapshot };
});

export const queueBotAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const action = readAction(input);
    const botId = text(record?.botId) || undefined;
    const routineId = text(record?.routineId) || undefined;
    const payload =
      record?.payload && typeof record.payload === "object" && !Array.isArray(record.payload)
        ? ({ ...(record.payload as Record<string, JsonValue>) } as { [key: string]: JsonValue })
        : ({} as { [key: string]: JsonValue });
    if ((action === "run_now" || action === "pause" || action === "resume" || action === "update_schedule") && !routineId) {
      throw new Error("Routine id is required.");
    }
    if (action === "send_message") {
      if (!botId) throw new Error("Bot id is required.");
      const body = text(payload.body) || text(payload.message);
      if (!body) throw new Error("Message body is required.");
      payload.body = body;
    }
    return { action, botId, routineId, payload };
  })
  .handler(async ({ data }): Promise<{ ok: true; actionId: string; triggered: BotActionsTriggerResult }> => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { queueBotAction: queue } = await import("./routines-store.server");
    const { actionId } = await queue({ ...data, createdBy: userId });
    const { triggerBotActionsWebhook } = await import("./bot-actions-trigger.server");
    const triggered = await triggerBotActionsWebhook();
    return { ok: true, actionId, triggered };
  });

export const setGrokBotDescriptor = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const botId = text(record?.botId);
    if (!botId) throw new Error("Bot id is required.");
    const raw = record?.descriptor;
    const descriptor = normalizeBotDescriptor(typeof raw === "string" ? raw.slice(0, BOT_DESCRIPTOR_MAX) : null);
    return { botId, descriptor };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { setGrokBotDescriptor: setDescriptor } = await import("./routines-store.server");
    await setDescriptor(data.botId, data.descriptor);
    return { ok: true, descriptor: data.descriptor };
  });

export const setGrokBotDisplayName = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const botId = text(record?.botId);
    if (!botId) throw new Error("Bot id is required.");
    const raw = record?.displayName;
    const displayName = normalizeBotDisplayName(typeof raw === "string" ? raw.slice(0, BOT_DISPLAY_NAME_MAX) : null);
    return { botId, displayName };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { setGrokBotDisplayName: setDisplayName } = await import("./routines-store.server");
    await setDisplayName(data.botId, data.displayName);
    return { ok: true, displayName: data.displayName };
  });

export const logManualBotRun = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const botId = text(record?.botId);
    if (!botId) throw new Error("Bot id is required.");
    return { botId, summary: text(record?.summary) || undefined };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { logManualBotRun: logRun } = await import("./routines-store.server");
    const result = await logRun({ botId: data.botId, summary: data.summary });
    return { ok: true, id: result.id };
  });

export const setGrokBotConnected = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const botId = text(record?.botId);
    if (!botId) throw new Error("Bot id is required.");
    return { botId, connected: record?.connected === true };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { setGrokBotConnected: setConnected } = await import("./routines-store.server");
    await setConnected(data.botId, data.connected);
    return { ok: true };
  });

export const setGrokRoutineVisible = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const record = asRecord(input);
    const routineId = text(record?.routineId);
    if (!routineId) throw new Error("Routine id is required.");
    return { routineId, showInGrove: record?.showInGrove === true };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { setGrokRoutineVisible: setVisible } = await import("./routines-store.server");
    await setVisible(data.routineId, data.showInGrove);
    return { ok: true };
  });

export const retryBotAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const actionId = text(asRecord(input)?.actionId);
    if (!actionId) throw new Error("Action id is required.");
    return { actionId };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { retryBotAction: retry } = await import("./routines-store.server");
    await retry(data.actionId);
    const { triggerBotActionsWebhook } = await import("./bot-actions-trigger.server");
    const triggered = await triggerBotActionsWebhook();
    return { ok: true, triggered };
  });

export const dismissBotAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const actionId = text(asRecord(input)?.actionId);
    if (!actionId) throw new Error("Action id is required.");
    return { actionId };
  })
  .handler(async ({ data }) => {
    const { requireCalendarViewer } = await import("./calendar-viewer.server");
    const userId = await requireCalendarViewer();
    const { claimCalendarOwner } = await import("./calendar-store.server");
    await claimCalendarOwner(userId);
    const { dismissBotAction: dismiss } = await import("./routines-store.server");
    await dismiss(data.actionId);
    return { ok: true };
  });
