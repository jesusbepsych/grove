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
import { applyProjectSync, readProjectFeed, setProjectSqlForTests } from "./projects-store.server.ts";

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
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0014_projects.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  setProjectSqlForTests(sql);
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

  it("keeps the tab view only", () => {
    const route = readFileSync(new URL("../../routes/api/projects.ts", import.meta.url), "utf8");
    assert.match(route, /GET:/);
    assert.doesNotMatch(route, /POST:|PATCH:|DELETE:/);
    const page = readFileSync(new URL("../../components/grove/projects.tsx", import.meta.url), "utf8");
    assert.match(page, /Project stage/);
    assert.doesNotMatch(page, />Stage</);
    assert.match(page, /useReducedMotion/);
    assert.match(page, /AnimatePresence/);
    assert.doesNotMatch(page, /onClick=\{.*edit|Approve|Drag/);
    const shell = readFileSync(new URL("../../components/grove/shell.tsx", import.meta.url), "utf8");
    assert.match(shell, /to: "\/projects", label: "Projects"/);
  });
});
