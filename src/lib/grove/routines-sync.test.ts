import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  DASHBOARD_BOT_ID,
  isInternalBot,
  isInternalRoutine,
  readRoutinesPush,
} from "./routines-sync.ts";
import {
  DEFAULT_GROVE_BOT_ACTIONS_WEBHOOK_URL,
  resetBotActionsTriggerForTests,
  triggerBotActionsWebhook,
} from "./bot-actions-trigger.server.ts";
import { BOT_ACTIONS_COOLDOWN_MS } from "./bot-actions-trigger.ts";

describe("routines sync payload", () => {
  it("reads bots, routines, runs, acks, and from-bot messages", () => {
    const push = readRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip" }],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "enabled",
          triggerKind: "cron",
          cron: "0 8 * * 1-5",
          timezone: "America/Chicago",
        },
      ],
      runs: [{ routineId: "routine-1", botId: "bot-1", status: "ok", startedAt: "2026-12-21T14:00:00.000Z" }],
      ackActions: [{ id: "act-1", status: "applied", resultText: "done" }],
      messages: [
        { botId: "bot-1", direction: "from_bot", body: "Brief is ready." },
        { botId: "bot-1", direction: "to_bot", body: "ignored" },
      ],
    });
    assert.equal(push.bots[0]?.name, "Pip");
    assert.equal(push.routines[0]?.cron, "0 8 * * 1-5");
    assert.equal(push.runs[0]?.id, "routine-1:2026-12-21T14:00:00.000Z");
    assert.equal(push.ackActions[0]?.resultText, "done");
    assert.equal(push.messages.length, 1);
    assert.throws(() => readRoutinesPush({ bots: [] }), /syncedAt/);
  });

  it("normalizes CRON_TZ prefixes and nested lastRun payloads", () => {
    const push = readRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip" }],
      routines: [
        {
          id: "routine-weekly",
          botId: "bot-1",
          name: "Wednesday brief",
          state: "enabled",
          triggerKind: "cron",
          cron: "CRON_TZ=America/Los_Angeles 0 15 * * 3",
          lastRun: { status: "succeeded", at: "2026-12-17T23:00:00.000Z" },
        },
      ],
    });
    assert.equal(push.routines[0]?.cron, "0 15 * * 3");
    assert.equal(push.routines[0]?.timezone, "America/Los_Angeles");
    assert.equal(push.routines[0]?.lastRunStatus, "success");
    assert.equal(push.routines[0]?.lastRunAt, "2026-12-17T23:00:00.000Z");
  });

  it("accepts Bot Schedule SHUFFLER and its routines even before any runs exist", () => {
    const push = readRoutinesPush({
      syncedAt: "2026-12-26T12:00:00.000Z",
      bots: [{ id: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8", name: "Bot Schedule SHUFFLER" }],
      routines: [
        {
          id: "riffle-shuffle",
          botId: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8",
          name: "Shuffle the board",
          state: "enabled",
          triggerKind: "cron",
          cron: "0 9 * * 1-5",
          timezone: "America/Chicago",
        },
      ],
    });
    assert.equal(push.bots[0]?.id, "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8");
    assert.equal(push.bots[0]?.name, "Bot Schedule SHUFFLER");
    assert.equal(push.routines[0]?.botId, "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8");
    assert.equal(isInternalBot("4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8", "Bot Schedule SHUFFLER"), false);
    assert.equal(isInternalRoutine("riffle-shuffle", "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8", "Bot Schedule SHUFFLER"), false);

    const empty = readRoutinesPush({
      syncedAt: "2026-12-26T12:05:00.000Z",
      bots: [{ id: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8", name: "Bot Schedule SHUFFLER" }],
    });
    assert.equal(empty.bots.length, 1);
    assert.equal(empty.routines.length, 0);
  });

  it("marks the dashboard bot and Grove sync routines as internal", () => {
    assert.equal(isInternalBot(DASHBOARD_BOT_ID, "Anything"), true);
    assert.equal(isInternalBot("other", "Dashboard PRODUCTION3"), true);
    assert.equal(isInternalRoutine("grove-routines-sync", "bot-1"), true);
    assert.equal(isInternalRoutine("morning-brief", "bot-1"), false);
  });

  it("treats bots with a visible non-internal routine as routine bots", async () => {
    const { botHasVisibleNonInternalRoutine, isManualOnlyBot } = await import("./routines-sync.ts");
    const routines = [
      { botId: "invoices", present: true, internal: false, showInGrove: true },
      { botId: DASHBOARD_BOT_ID, present: true, internal: true, showInGrove: false },
    ];
    assert.equal(botHasVisibleNonInternalRoutine(routines, "invoices"), true);
    assert.equal(isManualOnlyBot(routines, "invoices"), false);
    assert.equal(isManualOnlyBot(routines, DASHBOARD_BOT_ID), true);
  });
});

describe("bot actions trigger", () => {
  it("signs the webhook with a Stripe-style HMAC and a 5s cooldown", async () => {
    resetBotActionsTriggerForTests();
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetchImpl: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response("{}", { status: 200 });
    };
    const now = Date.parse("2026-12-21T12:00:00.000Z");
    const secret = "grove-sync-secret";
    const result = await triggerBotActionsWebhook({
      now,
      env: { GROVE_SYNC_SECRET: secret },
      fetchImpl,
    });
    assert.equal(result.triggered, true);
    assert.equal(calls[0]?.url, DEFAULT_GROVE_BOT_ACTIONS_WEBHOOK_URL);
    const headers = calls[0]?.init?.headers as Record<string, string>;
    const rawBody = String(calls[0]?.init?.body);
    const match = /^t=(\d+),v1=([0-9a-f]+)$/.exec(headers["x-grove-signature"] ?? "");
    assert.ok(match);
    const expected = createHmac("sha256", secret).update(`${match[1]}.${rawBody}`).digest("hex");
    assert.equal(match[2], expected);
    const blocked = await triggerBotActionsWebhook({ now: now + 1_000, env: { GROVE_SYNC_SECRET: secret }, fetchImpl });
    assert.equal(blocked.triggered, false);
    if (!blocked.triggered) {
      assert.equal(blocked.reason, "cooldown");
      assert.equal(blocked.retryAfterMs, BOT_ACTIONS_COOLDOWN_MS - 1_000);
    }
  });
});

describe("routines store", () => {
  it("upserts bots, preserves toggles, acks actions, and retries stale deliveries", async () => {
    const { store, pg } = await openRoutinesStore();
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [
        { id: "bot-1", name: "Pip" },
        { id: DASHBOARD_BOT_ID, name: "Dashboard PRODUCTION3" },
      ],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "enabled",
          triggerKind: "cron",
          cron: "0 8 * * 1-5",
          timezone: "America/Chicago",
        },
        {
          id: "grove-routines-sync",
          botId: DASHBOARD_BOT_ID,
          name: "Grove routines sync",
          state: "enabled",
          triggerKind: "cron",
          cron: "*/15 * * * *",
        },
      ],
      runs: [
        {
          id: "run-1",
          routineId: "routine-1",
          botId: "bot-1",
          status: "ok",
          startedAt: "2026-12-21T14:00:00.000Z",
          summary: "Brief filed.",
        },
      ],
      ackActions: [],
      messages: [],
    });

    let snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.length, 2);
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.runCount, 1);
    assert.equal(snapshot.routines.find((routine) => routine.id === "grove-routines-sync")?.internal, true);
    assert.equal(snapshot.routines.find((routine) => routine.id === "grove-routines-sync")?.showInGrove, false);

    await store.setGrokBotConnected("bot-1", false);
    await store.setGrokRoutineVisible("routine-1", false);
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "paused",
          triggerKind: "cron",
          cron: "0 8 * * 1-5",
        },
      ],
      runs: [
        {
          id: "run-1b",
          routineId: "routine-1",
          botId: "bot-1",
          status: "ok",
          startedAt: "2026-12-21T14:00:00.000Z",
        },
      ],
      ackActions: [],
      messages: [{ id: "msg-1", botId: "bot-1", direction: "from_bot", body: "Paused for now." }],
    });
    snapshot = await store.readGrokBotsSnapshot();
    const pip = snapshot.bots.find((bot) => bot.id === "bot-1");
    assert.equal(pip?.name, "Pip renamed");
    assert.equal(pip?.connected, false);
    assert.equal(snapshot.bots.find((bot) => bot.id === DASHBOARD_BOT_ID)?.present, false);
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.showInGrove, false);
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.state, "paused");
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.runCount, 1);
    assert.equal(snapshot.messages[0]?.body, "Paused for now.");

    const queued = await store.queueBotAction({
      action: "pause",
      botId: "bot-1",
      routineId: "routine-1",
      payload: {},
      createdBy: "user:test",
    });
    const pulled = await store.readPendingBotActions({ markDelivered: true, now: new Date("2026-12-21T13:05:00.000Z") });
    assert.equal(pulled.pendingActions[0]?.id, queued.actionId);
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.actions.find((action) => action.id === queued.actionId)?.status, "delivered");
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.pendingActionId, queued.actionId);

    await store.reclaimStaleActions(new Date(Date.now() + 11 * 60 * 1000));
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.actions.find((action) => action.id === queued.actionId)?.status, "pending");

    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:17:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "paused",
          triggerKind: "cron",
          cron: "0 8 * * 1-5",
        },
      ],
      runs: [],
      ackActions: [{ id: queued.actionId, status: "applied", resultText: "paused" }],
      messages: [],
    });
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-1")?.pendingActionId, null);
    assert.equal(snapshot.actions.find((action) => action.id === queued.actionId)?.status, "applied");

    const failed = await store.queueBotAction({
      action: "run_now",
      botId: "bot-1",
      routineId: "routine-1",
      createdBy: "user:test",
    });
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:18:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "paused",
          triggerKind: "cron",
        },
      ],
      runs: [],
      ackActions: [{ id: failed.actionId, status: "failed", error: "Bot was busy." }],
      messages: [],
    });
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.actions.find((action) => action.id === failed.actionId)?.status, "failed");
    await store.retryBotAction(failed.actionId);
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.actions.find((action) => action.id === failed.actionId)?.status, "pending");
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:19:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "paused",
          triggerKind: "cron",
        },
      ],
      runs: [],
      ackActions: [{ id: failed.actionId, status: "failed", error: "Still busy." }],
      messages: [],
    });
    await store.dismissBotAction(failed.actionId);
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.actions.find((action) => action.id === failed.actionId), undefined);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("persists a custom bot descriptor and keeps it across routine sync upserts", async () => {
    const { store, pg } = await openRoutinesStore();
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip" }],
      routines: [],
      runs: [],
      ackActions: [],
      messages: [],
    });
    await store.setGrokBotDescriptor("bot-1", "Finds the quiet sources.");
    let snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.find((bot) => bot.id === "bot-1")?.descriptor, "Finds the quiet sources.");

    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [],
      runs: [],
      ackActions: [],
      messages: [],
    });
    snapshot = await store.readGrokBotsSnapshot();
    const pip = snapshot.bots.find((bot) => bot.id === "bot-1");
    assert.equal(pip?.name, "Pip renamed");
    assert.equal(pip?.descriptor, "Finds the quiet sources.");

    await store.setGrokBotDescriptor("bot-1", null);
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.find((bot) => bot.id === "bot-1")?.descriptor, null);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("persists a Grove display name and keeps it across routine sync upserts", async () => {
    const { store, pg } = await openRoutinesStore();
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip" }],
      routines: [],
      runs: [],
      ackActions: [],
      messages: [],
    });
    await store.setGrokBotDisplayName("bot-1", "Pippin");
    let snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.find((bot) => bot.id === "bot-1")?.displayName, "Pippin");
    assert.equal(snapshot.bots.find((bot) => bot.id === "bot-1")?.name, "Pip");

    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T13:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip renamed" }],
      routines: [],
      runs: [],
      ackActions: [],
      messages: [],
    });
    snapshot = await store.readGrokBotsSnapshot();
    const pip = snapshot.bots.find((bot) => bot.id === "bot-1");
    assert.equal(pip?.name, "Pip renamed");
    assert.equal(pip?.displayName, "Pippin");

    const { mapLiveBots } = await import("./live-bots.ts");
    const mapped = mapLiveBots({
      ...snapshot,
      bots: snapshot.bots.map((bot) => ({ ...bot, connected: true, present: true })),
    });
    assert.equal(mapped.find((bot) => bot.id === "bot-1")?.name, "Pippin");

    await store.setGrokBotDisplayName("bot-1", null);
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.find((bot) => bot.id === "bot-1")?.displayName, null);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("ignores excluded bots on routines sync and drops their rows", async () => {
    const { store, pg } = await openRoutinesStore();
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [
        { id: "bot-1", name: "Pip" },
        { id: "0e007f9c-a22a-4303-8c14-a0089a4526b9", name: "Grok Bot" },
        { id: "growth-x", name: "X Growth Builder" },
      ],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "enabled",
          triggerKind: "cron",
        },
        {
          id: "grok-routine",
          botId: "0e007f9c-a22a-4303-8c14-a0089a4526b9",
          name: "Daily note",
          state: "enabled",
          triggerKind: "cron",
        },
      ],
      runs: [
        {
          id: "run-grok",
          routineId: "grok-routine",
          botId: "0e007f9c-a22a-4303-8c14-a0089a4526b9",
          status: "success",
          startedAt: "2026-12-21T14:00:00.000Z",
        },
      ],
      ackActions: [],
      messages: [],
    });
    const snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.bots.some((bot) => bot.id === "bot-1"), true);
    assert.equal(snapshot.bots.some((bot) => bot.name === "Grok Bot" || bot.name === "X Growth Builder"), false);
    assert.equal(snapshot.routines.some((routine) => routine.id === "grok-routine"), false);
    assert.equal(snapshot.runs.some((run) => run.botId === "0e007f9c-a22a-4303-8c14-a0089a4526b9"), false);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("records lastRun into grok_routine_runs and keeps run_count idempotent across syncs", async () => {
    const { store, pg } = await openRoutinesStore();
    const push = {
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: "bot-1", name: "Pip" }],
      routines: [
        {
          id: "routine-weekly",
          botId: "bot-1",
          name: "Wednesday brief",
          state: "enabled" as const,
          triggerKind: "cron" as const,
          cron: "0 15 * * 3",
          timezone: "America/Los_Angeles",
          lastRunStatus: "success",
          lastRunAt: "2026-12-17T23:00:00.000Z",
        },
      ],
      runs: [],
      ackActions: [],
      messages: [],
    };
    await store.applyRoutinesPush(push);
    let snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-weekly")?.runCount, 1);
    assert.equal(snapshot.runs.some((run) => run.id === "routine-weekly:2026-12-17T23:00:00.000Z"), true);

    await store.applyRoutinesPush({ ...push, syncedAt: "2026-12-21T13:00:00.000Z" });
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-weekly")?.runCount, 1);

    await store.applyRoutinesPush({
      ...push,
      syncedAt: "2026-12-24T23:05:00.000Z",
      routines: [
        {
          ...push.routines[0]!,
          lastRunAt: "2026-12-24T23:00:00.000Z",
        },
      ],
    });
    snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.routines.find((routine) => routine.id === "routine-weekly")?.runCount, 2);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("counts manual_chat runs toward a bot with no visible routines", async () => {
    const { store, pg } = await openRoutinesStore();
    const { DASHBOARD_BOT_ID } = await import("./routines-sync.ts");
    const { mapLiveBots } = await import("./live-bots.ts");
    const { rosterNextStatus } = await import("./model.ts");
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [{ id: DASHBOARD_BOT_ID, name: "Dashboard PRODUCTION3" }],
      routines: [
        {
          id: "grove-routines-sync",
          botId: DASHBOARD_BOT_ID,
          name: "Grove routines sync",
          state: "enabled",
          triggerKind: "cron",
          cron: "*/15 * * * *",
        },
      ],
      runs: [
        {
          id: "manual-1",
          routineId: `manual:${DASHBOARD_BOT_ID}`,
          botId: DASHBOARD_BOT_ID,
          status: "success",
          startedAt: "2026-12-21T18:00:00.000Z",
          triggerSource: "manual_chat",
          summary: "Dashboard PRODUCTION3 had a manual session.",
        },
      ],
      ackActions: [],
      messages: [],
    });
    await store.logManualBotRun({
      botId: DASHBOARD_BOT_ID,
      startedAt: "2026-12-21T19:00:00.000Z",
    });
    const snapshot = await store.readGrokBotsSnapshot();
    const [bot] = mapLiveBots(snapshot);
    assert.equal(bot?.name, "Dashboard PRODUCTION3");
    assert.equal(bot?.routines.length, 0);
    assert.equal(bot?.manualOnly, true);
    assert.equal(bot?.manualRunCount, 2);
    assert.equal(bot?.routinesCompleted, 2);
    assert.equal(bot?.reports.some((report) => report.summary.includes("manual session")), true);
    assert.equal(rosterNextStatus(bot!, new Date("2026-12-21T20:00:00.000Z")), "Manual · Last used today");

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });

  it("ignores and prunes manual_chat rows for routine bots, including after a Grove message", async () => {
    const { store, pg } = await openRoutinesStore();
    const { mapLiveBots } = await import("./live-bots.ts");
    await store.applyRoutinesPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      bots: [
        { id: "invoices", name: "Invoices PRODUCTION" },
        { id: "shorts", name: "SHORTS REVIEWER" },
        { id: DASHBOARD_BOT_ID, name: "Dashboard PRODUCTION3" },
      ],
      routines: [
        {
          id: "invoice-routine",
          botId: "invoices",
          name: "Invoice sweep",
          state: "enabled",
          triggerKind: "cron",
          cron: "0 9 * * 1-5",
        },
        {
          id: "shorts-routine",
          botId: "shorts",
          name: "Review shorts",
          state: "enabled",
          triggerKind: "cron",
          cron: "0 10 * * 1-5",
        },
        {
          id: "grove-routines-sync",
          botId: DASHBOARD_BOT_ID,
          name: "Grove routines sync",
          state: "enabled",
          triggerKind: "cron",
          cron: "*/15 * * * *",
        },
      ],
      runs: [
        {
          id: "manual-invoices",
          routineId: "manual:invoices",
          botId: "invoices",
          status: "success",
          startedAt: "2026-12-21T18:00:00.000Z",
          triggerSource: "manual_chat",
        },
        {
          id: "manual-shorts",
          routineId: "manual:shorts",
          botId: "shorts",
          status: "success",
          startedAt: "2026-12-21T18:05:00.000Z",
          triggerSource: "manual_chat",
        },
        {
          id: "manual-dash",
          routineId: `manual:${DASHBOARD_BOT_ID}`,
          botId: DASHBOARD_BOT_ID,
          status: "success",
          startedAt: "2026-12-21T18:10:00.000Z",
          triggerSource: "manual_chat",
        },
      ],
      ackActions: [],
      messages: [],
    });

    let snapshot = await store.readGrokBotsSnapshot();
    assert.equal(snapshot.runs.some((run) => run.botId === "invoices" && run.triggerSource === "manual_chat"), false);
    assert.equal(snapshot.runs.some((run) => run.botId === "shorts" && run.triggerSource === "manual_chat"), false);
    assert.equal(snapshot.runs.some((run) => run.botId === DASHBOARD_BOT_ID && run.triggerSource === "manual_chat"), true);

    let mapped = mapLiveBots(snapshot);
    const invoices = mapped.find((bot) => bot.id === "invoices");
    const shorts = mapped.find((bot) => bot.id === "shorts");
    const dashboard = mapped.find((bot) => bot.id === DASHBOARD_BOT_ID);
    assert.equal(invoices?.manualOnly, false);
    assert.equal(invoices?.routinesCompleted, 0);
    assert.equal(shorts?.routinesCompleted, 0);
    assert.equal(dashboard?.manualOnly, true);
    assert.equal(dashboard?.manualRunCount, 1);
    assert.equal(dashboard?.routinesCompleted, 1);

    await store.queueBotAction({
      action: "send_message",
      botId: "invoices",
      payload: { body: "Please file the invoices." },
      createdBy: "user:test",
    });
    snapshot = await store.readGrokBotsSnapshot();
    mapped = mapLiveBots(snapshot);
    assert.equal(mapped.find((bot) => bot.id === "invoices")?.routinesCompleted, 0);
    assert.equal(snapshot.runs.some((run) => run.botId === "invoices"), false);
    assert.equal(snapshot.messages.some((message) => message.botId === "invoices" && message.body === "Please file the invoices."), true);

    await store.queueBotAction({
      action: "send_message",
      botId: DASHBOARD_BOT_ID,
      payload: { body: "Log a dashboard check." },
      createdBy: "user:test",
    });
    snapshot = await store.readGrokBotsSnapshot();
    mapped = mapLiveBots(snapshot);
    assert.equal(mapped.find((bot) => bot.id === DASHBOARD_BOT_ID)?.manualRunCount, 2);
    assert.equal(mapped.find((bot) => bot.id === DASHBOARD_BOT_ID)?.routinesCompleted, 2);

    await assert.rejects(() => store.logManualBotRun({ botId: "invoices" }), /scheduled runs/);

    store.setRoutinesSqlForTests(null);
    await pg.close();
  });
});

async function openRoutinesStore() {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFile } = await import("node:fs/promises");
  const pg = new PGlite();
  await pg.exec(await readFile(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0003_calendar_event_color.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0004_grok_bot_routines.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0005_grok_bot_descriptor.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0008_bot_live_status.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0014_projects.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0015_grove_bot_overrides.sql", import.meta.url), "utf8"));
  const sql = Object.assign(
    async () => {
      throw new Error("tagged SQL is unused in this test");
    },
    {
      query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    },
  );
  const store = await import("./routines-store.server.ts");
  store.setRoutinesSqlForTests(sql as never);
  const projects = await import("./projects-store.server.ts");
  projects.setProjectSqlForTests(sql as never);
  return { store, pg };
}
