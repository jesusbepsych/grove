import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mapLiveBots, routineRunSummary } from "./live-bots.ts";
import { withSampleBots } from "./model.ts";
import type { GrokBotsSnapshot } from "./routines-types.ts";
import type { Bot } from "./types.ts";

describe("activity grammar", () => {
  it("turns a success status into a completed-routine sentence", () => {
    assert.equal(routineRunSummary("Pip", "success"), "Pip completed a routine.");
    assert.equal(routineRunSummary("Mara", "ok"), "Mara completed a routine.");
    assert.doesNotMatch(routineRunSummary("Otto", "success"), /success a routine/);
  });

  it("falls back to ran a routine for unknown statuses", () => {
    assert.equal(routineRunSummary("Nia", "queued"), "Nia ran a routine.");
  });
});

describe("live snapshot mapping", () => {
  it("uses a grammatical fallback summary when a run has no summary", () => {
    const snapshot: GrokBotsSnapshot = {
      lastSyncedAt: "2026-12-21T12:00:00.000Z",
      lastStatus: "ok",
      lastError: null,
      bots: [
        {
          id: "bot-1",
          name: "Pip",
          connected: true,
          internal: false,
          present: true,
          firstSeenAt: "2026-12-01T00:00:00.000Z",
          lastSeenAt: "2026-12-21T12:00:00.000Z",
          descriptor: "Finds the quiet sources.",
        },
      ],
      routines: [],
      runs: [
        {
          id: "run-1",
          routineId: "routine-1",
          botId: "bot-1",
          status: "success",
          startedAt: "2026-12-21T14:00:00.000Z",
          finishedAt: "2026-12-21T14:01:00.000Z",
          triggerSource: "cron",
          actionId: null,
          summary: null,
        },
      ],
      actions: [],
      messages: [],
    };
    const [bot] = mapLiveBots(snapshot);
    assert.equal(bot?.reports[0]?.summary, "Pip completed a routine.");
    assert.equal(bot?.descriptor, "Finds the quiet sources.");
  });

  it("adds manual_chat runs to the bot total without double-counting visible routines", () => {
    const snapshot: GrokBotsSnapshot = {
      lastSyncedAt: "2026-12-21T12:00:00.000Z",
      lastStatus: "ok",
      lastError: null,
      bots: [
        {
          id: "bot-1",
          name: "Pip",
          connected: true,
          internal: false,
          present: true,
          firstSeenAt: "2026-12-01T00:00:00.000Z",
          lastSeenAt: "2026-12-21T12:00:00.000Z",
          descriptor: null,
        },
      ],
      routines: [
        {
          id: "routine-1",
          botId: "bot-1",
          name: "Morning brief",
          state: "enabled",
          triggerKind: "cron",
          cron: "CRON_TZ=America/Los_Angeles 0 15 * * 3",
          timezone: null,
          scheduleJson: null,
          nextRunAt: null,
          lastRunStatus: "success",
          lastRunAt: "2026-12-17T23:00:00.000Z",
          runCount: 4,
          internal: false,
          showInGrove: true,
          present: true,
          desiredJson: null,
          pendingActionId: null,
        },
      ],
      runs: [
        {
          id: "manual-1",
          routineId: "manual:bot-1",
          botId: "bot-1",
          status: "success",
          startedAt: "2026-12-21T18:00:00.000Z",
          finishedAt: "2026-12-21T18:00:00.000Z",
          triggerSource: "manual_chat",
          actionId: null,
          summary: null,
        },
      ],
      actions: [],
      messages: [],
      manualRuns: [
        { botId: "bot-1", routineId: "manual:bot-1", count: 2, lastStartedAt: "2026-12-21T18:00:00.000Z" },
        { botId: "bot-1", routineId: "routine-1", count: 1, lastStartedAt: "2026-12-17T23:00:00.000Z" },
      ],
    };
    const [bot] = mapLiveBots(snapshot);
    assert.equal(bot?.routines[0]?.cron, "0 15 * * 3");
    assert.equal(bot?.routines[0]?.timezone, "America/Los_Angeles");
    assert.equal(bot?.manualRunCount, 2);
    assert.equal(bot?.routinesCompleted, 6);
    assert.equal(bot?.reports[0]?.summary, "Pip had a manual session.");
  });
});

describe("sample Sol visibility", () => {
  it("hides the sample running bot once live Grok Bots are present", () => {
    const live: Bot = {
      id: "bot-1",
      name: "Pip",
      grokId: "bot-1",
      role: "research",
      personality: "curious",
      createdAt: "2026-12-01T00:00:00.000Z",
      interactions: 1,
      routines: [],
      reports: [],
      discontinued: false,
      live: true,
    };
    const shown = withSampleBots([live], true, new Date("2026-12-21T12:00:00.000Z"));
    assert.equal(shown.some((bot) => bot.id === "sample-sol" || bot.name === "Sol"), false);
  });

  it("still shows Sol for sample-only sessions", () => {
    const shown = withSampleBots([], true, new Date("2026-12-21T12:00:00.000Z"));
    assert.equal(shown.some((bot) => bot.name === "Sol"), true);
  });
});
