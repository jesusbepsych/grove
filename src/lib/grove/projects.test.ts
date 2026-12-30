import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { setCalendarSqlForTests } from "./calendar-store.server.ts";
import { claimGroveOwner, setGroveOwnerSqlForTests } from "./grove-owner.server.ts";
import { handleProjectSyncPost, handleProjectsGet, setProjectOwnerForTests } from "./projects-handlers.server.ts";
import {
  PROJECTS_WRITER_BOT_ID,
  filterAccounts,
  groupProjectsByBot,
  needsYouItems,
  readProjectSync,
  sortAccounts,
  type ProjectSyncPayload,
} from "./projects.ts";
import {
  applyProjectSync,
  dismissNeedsYou,
  readProjectFeed,
  respondNeedsYou,
  setProjectSqlForTests,
} from "./projects-store.server.ts";
import { setRoutinesSqlForTests, applyRoutinesPush, readPendingBotActions } from "./routines-store.server.ts";
import { GROK_BOT_ID, X_GROWTH_BUILDER_BOT_ID } from "./excluded-bots.ts";
import { handleNeedsYouPost } from "./projects-handlers.server.ts";

const SECRET = "grove-projects-secret";

function toSql(pg: PGlite): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1] ?? ""}`;
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as unknown as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function withProjectDb(run: (pg: PGlite) => Promise<void>): Promise<void> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0004_grok_bot_routines.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0005_grok_bot_descriptor.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0008_bot_live_status.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0014_projects.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0015_grove_bot_overrides.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  setProjectSqlForTests(sql);
  setRoutinesSqlForTests(sql);
  setCalendarSqlForTests(sql);
  setGroveOwnerSqlForTests(sql);
  const previous = process.env.GROVE_SYNC_SECRET;
  process.env.GROVE_SYNC_SECRET = SECRET;
  try {
    await run(pg);
  } finally {
    if (previous == null) delete process.env.GROVE_SYNC_SECRET;
    else process.env.GROVE_SYNC_SECRET = previous;
    setProjectSqlForTests(null);
    setRoutinesSqlForTests(null);
    setCalendarSqlForTests(null);
    setGroveOwnerSqlForTests(null);
    setProjectOwnerForTests(null);
    await pg.close();
  }
}

function helperPayload(overrides: Partial<ProjectSyncPayload> = {}): ProjectSyncPayload {
  return {
    botId: PROJECTS_WRITER_BOT_ID,
    botName: "Bot SUB_MANAGER",
    syncedAt: "2026-12-30T08:44:20.450Z",
    lastSweepAt: "2026-12-30T08:44:20.450Z",
    bots: [
      {
        id: "bot-a",
        name: "Dashboard PRODUCTION3",
        previousNames: ["Old Dashboard"],
        transcriptReadable: true,
        note: "Keeps the registry.",
      },
    ],
    projects: [
      {
        id: "proj-1",
        name: "Grove Projects tab",
        ownerBotId: "bot-a",
        collaboratorBotIds: [],
        type: "venture",
        projectStages: ["Idea", "Research", "Setup", "Building", "Launched", "Growing"],
        projectStage: "Building",
        status: "active",
        blocked: true,
        blockers: [
          {
            id: "blk-1",
            summary: "Need a decision on the tab name.",
            whoActs: "jesus",
            needsJesus: true,
            openedAt: "2026-12-29T18:00:00.000Z",
            resolvedAt: null,
          },
        ],
        nextStep: "Ship the view-only tab.",
        evidence: "Spec is in the shared store.",
        confidence: "confirmed",
        lastActivityAt: "2026-12-30T08:00:00.000Z",
        lastCheckedAt: "2026-12-30T08:44:20.450Z",
      },
    ],
    accounts: [
      {
        id: "acct-1",
        type: "domain",
        service: "Namecheap",
        handleOrUrl: "grove.example",
        linkedProjectIds: ["proj-1"],
        status: "active",
        cost: { amount: 12, currency: "USD", period: "year", note: "renews yearly" },
        trialEndsAt: "2027-01-04",
        renewalAt: "2027-01-10",
        acquiredAt: "2026-01-10",
        autoRenew: true,
        notes: null,
      },
      {
        id: "acct-2",
        type: "service",
        service: "Figma",
        handleOrUrl: null,
        linkedProjectIds: ["proj-1"],
        status: "planned",
        cost: null,
        trialEndsAt: null,
        renewalAt: "2027-02-01",
        acquiredAt: null,
        autoRenew: null,
        notes: null,
      },
    ],
    history: [
      {
        id: "hist-1",
        at: "2026-12-30T08:44:20.450Z",
        kind: "baseline",
        projectId: "proj-1",
        accountId: null,
        botId: "bot-a",
        summary: "Baseline snapshot.",
        notified: true,
        baseline: true,
      },
    ],
    ...overrides,
  };
}

function signedRequest(body: string, extra: Record<string, string> = {}): Request {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");
  return new Request("https://grove.test/api/bots/projects/sync", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-cursor-app-token": "app-token-is-not-the-sync-secret",
      authorization: `Bearer ${SECRET}`,
      "x-grove-signature": `t=${timestamp},v1=${signature}`,
      ...extra,
    },
    body,
  });
}

describe("project tracker helpers", () => {
  it("accepts the writer helper payload shape", () => {
    const parsed = readProjectSync(helperPayload());
    assert.equal(parsed.botId, PROJECTS_WRITER_BOT_ID);
    assert.equal(parsed.projects[0]?.projectStage, "Building");
    assert.equal(parsed.accounts[1]?.cost, null);
  });

  it("groups projects by bot, lists Needs you blockers, and sorts accounts", () => {
    const feed = helperPayload();
    const groups = groupProjectsByBot(feed);
    assert.equal(groups[0]?.bot.name, "Dashboard PRODUCTION3");
    assert.equal(groups[0]?.projects[0]?.id, "proj-1");
    const needs = needsYouItems(feed);
    assert.equal(needs.length, 1);
    assert.equal(needs[0]?.summary, "Need a decision on the tab name.");
    const sorted = sortAccounts(feed.accounts);
    assert.deepEqual(
      sorted.map((account) => account.id),
      ["acct-1", "acct-2"],
    );
    const filtered = filterAccounts(feed.accounts, feed.projects, "figma");
    assert.equal(filtered[0]?.id, "acct-2");
  });
});

describe("project sync ingest", () => {
  it("accepts a signed helper payload and upserts by id", async () => {
    await withProjectDb(async () => {
      const first = await handleProjectSyncPost(signedRequest(JSON.stringify(helperPayload())));
      assert.equal(first.status, 200);
      const firstBody = (await first.json()) as { ok: boolean; upserted: { bots: number; projects: number; accounts: number; history: number } };
      assert.equal(firstBody.ok, true);
      assert.deepEqual(firstBody.upserted, { bots: 1, projects: 1, accounts: 2, history: 1 });

      const updated = helperPayload({
        projects: [
          {
            ...helperPayload().projects[0]!,
            projectStage: "Launched",
            blocked: false,
            blockers: [
              {
                id: "blk-1",
                summary: "Need a decision on the tab name.",
                whoActs: "jesus",
                needsJesus: true,
                openedAt: "2026-12-29T18:00:00.000Z",
                resolvedAt: "2026-12-30T09:00:00.000Z",
              },
            ],
          },
        ],
      });
      const second = await handleProjectSyncPost(signedRequest(JSON.stringify(updated)));
      assert.equal(second.status, 200);
      const feed = await readProjectFeed();
      assert.equal(feed.projects.length, 1);
      assert.equal(feed.projects[0]?.projectStage, "Launched");
      assert.equal(feed.projects[0]?.blocked, false);
      assert.equal(feed.accounts.length, 2);
    });
  });

  it("rejects a bad signature with 401", async () => {
    await withProjectDb(async () => {
      const body = JSON.stringify(helperPayload());
      const timestamp = Math.floor(Date.now() / 1000);
      const bad = await handleProjectSyncPost(
        new Request("https://grove.test/api/bots/projects/sync", {
          method: "POST",
          headers: {
            authorization: `Bearer ${SECRET}`,
            "content-type": "application/json",
            "x-grove-signature": `t=${timestamp},v1=${"0".repeat(64)}`,
          },
          body,
        }),
      );
      assert.equal(bad.status, 401);

      const missing = await handleProjectSyncPost(
        new Request("https://grove.test/api/bots/projects/sync", {
          method: "POST",
          headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json" },
          body,
        }),
      );
      assert.equal(missing.status, 401);
    });
  });

  it("rejects a different botId with 403", async () => {
    await withProjectDb(async () => {
      const body = JSON.stringify(helperPayload({ botId: "someone-else" }));
      const denied = await handleProjectSyncPost(signedRequest(body));
      assert.equal(denied.status, 403);
      const feed = await readProjectFeed();
      assert.equal(feed.projects.length, 0);
    });
  });

  it("does not reuse the routines snapshot webhook", () => {
    const route = readFileSync(new URL("../../routes/api/bots/projects/sync.ts", import.meta.url), "utf8");
    assert.match(route, /\/api\/bots\/projects\/sync/);
    assert.doesNotMatch(route, /routines-sync/);
    const handler = readFileSync(new URL("./projects-handlers.server.ts", import.meta.url), "utf8");
    assert.match(handler, /authorizeInvoiceSync/);
  });
});

describe("project owner read", () => {
  it("returns the feed for the signed-in owner and 401 when signed out", async () => {
    await withProjectDb(async () => {
      await applyProjectSync(readProjectSync(helperPayload()));
      await claimGroveOwner("user:owner");
      setProjectOwnerForTests(async (request) => {
        if (request.headers.get("x-grove-test-session") !== "owner") throw new Error("Unauthorized");
        return claimGroveOwner("user:owner");
      });

      const signedIn = await handleProjectsGet(
        new Request("https://grove.test/api/projects", {
          headers: { "x-grove-test-session": "owner" },
        }),
      );
      assert.equal(signedIn.status, 200);
      assert.equal(signedIn.headers.get("cache-control"), "no-store");
      const body = (await signedIn.json()) as {
        ok: boolean;
        revision: string;
        projects: Array<{ id: string }>;
        accounts: unknown[];
      };
      assert.equal(body.ok, true);
      assert.ok(body.revision);
      assert.equal(body.projects[0]?.id, "proj-1");
      assert.equal(body.accounts.length, 2);

      const signedOut = await handleProjectsGet(new Request("https://grove.test/api/projects"));
      assert.equal(signedOut.status, 401);

      const handler = readFileSync(new URL("./projects-handlers.server.ts", import.meta.url), "utf8");
      const viewer = readFileSync(new URL("./projects-viewer.server.ts", import.meta.url), "utf8");
      assert.match(handler, /requireProjectOwner/);
      assert.match(viewer, /requireIdentity/);
      assert.match(viewer, /claimGroveOwner/);
    });
  });

  it("keeps the tab view only except Needs you dismiss and answers", () => {
    const route = readFileSync(new URL("../../routes/api/projects.ts", import.meta.url), "utf8");
    assert.match(route, /GET:/);
    assert.doesNotMatch(route, /POST:|PATCH:|DELETE:/);
    const needsYou = readFileSync(new URL("../../routes/api/projects/needs-you.ts", import.meta.url), "utf8");
    assert.match(needsYou, /POST:/);
    const page = readFileSync(new URL("../../components/grove/projects.tsx", import.meta.url), "utf8");
    assert.match(page, /Project stage/);
    assert.doesNotMatch(page, />Stage</);
    assert.match(page, /useReducedMotion/);
    assert.match(page, /AnimatePresence/);
    assert.match(page, /Confirm/);
    assert.match(page, /Not necessary/);
    assert.match(page, /Dismiss/);
    assert.doesNotMatch(page, /onClick=\{.*edit|Approve|Drag/);
    const shell = readFileSync(new URL("../../components/grove/shell.tsx", import.meta.url), "utf8");
    assert.match(shell, /to: "\/projects", label: "Projects"/);
  });
});

describe("needs you dismiss and answers", () => {
  it("hides a dismissed item until the next projects sync, then shows it again if still unresolved", async () => {
    await withProjectDb(async () => {
      await applyProjectSync(readProjectSync(helperPayload()));
      await dismissNeedsYou("blk-1");
      let feed = await readProjectFeed();
      assert.equal(needsYouItems(feed).length, 0);
      assert.equal(feed.needsYouResponses[0]?.kind, "dismissed");

      await applyProjectSync(readProjectSync(helperPayload({ syncedAt: "2026-12-30T09:00:00.000Z" })));
      feed = await readProjectFeed();
      assert.equal(needsYouItems(feed).length, 1);
      assert.equal(needsYouItems(feed)[0]?.blockerId, "blk-1");
    });
  });

  it("queues needs_you_response, returns it in pendingActions, and keeps or restores the item from the ack", async () => {
    await withProjectDb(async () => {
      await applyProjectSync(readProjectSync(helperPayload()));
      await claimGroveOwner("user:owner");
      setProjectOwnerForTests(async (request) => {
        if (request.headers.get("x-grove-test-session") !== "owner") throw new Error("Unauthorized");
        return claimGroveOwner("user:owner");
      });

      const queued = await handleNeedsYouPost(
        new Request("https://grove.test/api/projects/needs-you", {
          method: "POST",
          headers: { "content-type": "application/json", "x-grove-test-session": "owner" },
          body: JSON.stringify({ blockerId: "blk-1", action: "confirm" }),
        }),
      );
      assert.equal(queued.status, 200);
      const queuedBody = (await queued.json()) as { ok: boolean; actionId: string };
      assert.equal(queuedBody.ok, true);

      let feed = await readProjectFeed();
      assert.equal(needsYouItems(feed).length, 0);
      assert.equal(feed.needsYouResponses[0]?.response, "confirm");
      assert.equal(feed.needsYouResponses[0]?.status, "pending");

      const pending = await readPendingBotActions({ markDelivered: false });
      const action = pending.pendingActions.find((item) => item.id === queuedBody.actionId);
      assert.equal(action?.action, "needs_you_response");
      assert.equal(action?.botId, "bot-a");
      assert.equal(action?.payload.projectId, "proj-1");
      assert.equal(action?.payload.projectName, "Grove Projects tab");
      assert.equal(action?.payload.blockerId, "blk-1");
      assert.equal(action?.payload.blockerText, "Need a decision on the tab name.");
      assert.equal(action?.payload.response, "confirm");
      assert.equal(typeof action?.payload.requestedAt, "string");

      await applyRoutinesPush({
        syncedAt: "2026-12-30T09:10:00.000Z",
        bots: [],
        routines: [],
        runs: [],
        ackActions: [{ id: queuedBody.actionId, status: "applied", resultText: "noted" }],
        messages: [],
      });
      feed = await readProjectFeed();
      assert.equal(feed.needsYouResponses[0]?.status, "applied");
      await applyProjectSync(readProjectSync(helperPayload({ syncedAt: "2026-12-30T09:11:00.000Z" })));
      feed = await readProjectFeed();
      assert.equal(needsYouItems(feed).length, 0);

      const failed = await respondNeedsYou({ blockerId: "blk-1", response: "not_necessary", createdBy: "user:owner" });
      await applyRoutinesPush({
        syncedAt: "2026-12-30T09:12:00.000Z",
        bots: [],
        routines: [],
        runs: [],
        ackActions: [{ id: failed.actionId, status: "failed", error: "Bot was busy." }],
        messages: [],
      });
      feed = await readProjectFeed();
      const restored = needsYouItems(feed);
      assert.equal(restored.length, 1);
      assert.equal(restored[0]?.error, "Bot was busy.");
    });
  });

  it("ignores excluded bots on project sync and keeps them off the feed", async () => {
    await withProjectDb(async () => {
      const payload = helperPayload({
        bots: [
          ...helperPayload().bots,
          {
            id: GROK_BOT_ID,
            name: "Grok Bot",
            previousNames: [],
            transcriptReadable: true,
          },
          {
            id: "growth-x",
            name: "X Growth Builder",
            previousNames: [],
            transcriptReadable: false,
          },
        ],
        projects: [
          ...helperPayload().projects,
          {
            ...helperPayload().projects[0]!,
            id: "grok-bot-whats-new",
            name: "Weekly What's new note",
            ownerBotId: GROK_BOT_ID,
          },
          {
            ...helperPayload().projects[0]!,
            id: "x-growth-builder",
            name: "X Growth Builder mission",
            ownerBotId: "growth-x",
          },
        ],
        history: [
          ...helperPayload().history,
          {
            id: "hist-grok",
            at: "2026-12-30T08:44:20.450Z",
            kind: "baseline",
            projectId: "grok-bot-whats-new",
            accountId: null,
            botId: GROK_BOT_ID,
            summary: "Grok Bot baseline.",
            notified: true,
            baseline: true,
          },
        ],
      });
      const result = await applyProjectSync(readProjectSync(payload));
      assert.equal(result.bots, 1);
      assert.equal(result.projects, 1);
      const feed = await readProjectFeed();
      assert.equal(feed.bots.some((bot) => bot.id === GROK_BOT_ID || bot.name === "X Growth Builder"), false);
      assert.equal(feed.projects.some((project) => project.id === "x-growth-builder" || project.ownerBotId === GROK_BOT_ID), false);
      assert.equal(feed.history.some((item) => item.botId === GROK_BOT_ID), false);
      assert.equal(X_GROWTH_BUILDER_BOT_ID.length > 0, true);
    });
  });
});
