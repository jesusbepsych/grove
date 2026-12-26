import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { setDispatchSqlForTests, upsertDispatches } from "./dispatch-store.server.ts";
import { setGroveOwnerSqlForTests } from "./grove-owner.server.ts";
import {
  LIVE_STATUS_STALE_RUN_MS,
  effectiveLiveStatus,
  homeLiveChipLabel,
  liveRunElapsedLabel,
  liveRunQuestLabel,
  liveStatusArrivals,
  readBotLiveStatusWrite,
} from "./live-status.ts";
import {
  handleBotStatusGet,
  handleBotStatusPost,
  handleDispatchSyncPost,
} from "./live-status-handlers.server.ts";
import {
  finishLiveRunsForDispatches,
  listBotLiveStatuses,
  setLiveStatusSqlForTests,
  writeBotLiveStatus,
} from "./live-status-store.server.ts";

const SECRET = "grove-live-status-secret";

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

async function withLiveDb(run: (pg: PGlite) => Promise<void>): Promise<void> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0008_bot_live_status.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  setDispatchSqlForTests(sql);
  setLiveStatusSqlForTests(sql);
  setGroveOwnerSqlForTests(sql);
  const previous = process.env.GROVE_SYNC_SECRET;
  process.env.GROVE_SYNC_SECRET = SECRET;
  try {
    await run(pg);
  } finally {
    if (previous == null) delete process.env.GROVE_SYNC_SECRET;
    else process.env.GROVE_SYNC_SECRET = previous;
    setDispatchSqlForTests(null);
    setLiveStatusSqlForTests(null);
    setGroveOwnerSqlForTests(null);
    await pg.close();
  }
}

function syncHeaders(body: string, extra: Record<string, string> = {}): HeadersInit {
  return {
    authorization: `Bearer ${SECRET}`,
    "content-type": "application/json",
    accept: "application/json",
    ...extra,
  };
}

describe("live status payloads", () => {
  it("reads running and idle writes and rejects a missing bot or status", () => {
    const running = readBotLiveStatusWrite({
      botId: "pip",
      botName: "Pip",
      routineId: "pip-brief",
      routineName: "Morning brief",
      status: "running",
      at: "2026-12-23T14:00:00.000Z",
    });
    assert.equal(running.botId, "pip");
    assert.equal(running.status, "running");
    assert.equal(running.at, "2026-12-23T14:00:00.000Z");
    assert.throws(() => readBotLiveStatusWrite({ status: "running" }), /botId/);
    assert.throws(() => readBotLiveStatusWrite({ botId: "pip", status: "paused" }), /running/);
    const shuffler = readBotLiveStatusWrite({
      botId: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8",
      botName: "Bot Schedule SHUFFLER",
      status: "running",
      at: "2026-12-26T12:00:00.000Z",
    });
    assert.equal(shuffler.botId, "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8");
    assert.equal(shuffler.botName, "Bot Schedule SHUFFLER");
  });

  it("marks a running row idle after the 25-minute safety timeout", () => {
    const startedAt = "2026-12-23T14:00:00.000Z";
    const row = {
      botId: "pip",
      botName: "Pip",
      status: "running" as const,
      routineId: "pip-brief",
      routineName: "Morning brief",
      startedAt,
      finishedAt: null,
      lastDispatchAt: null,
      updatedAt: startedAt,
    };
    const fresh = effectiveLiveStatus(row, Date.parse(startedAt) + LIVE_STATUS_STALE_RUN_MS);
    assert.equal(fresh.status, "running");
    assert.equal(fresh.timedOut, false);
    const stale = effectiveLiveStatus(row, Date.parse(startedAt) + LIVE_STATUS_STALE_RUN_MS + 1);
    assert.equal(stale.status, "idle");
    assert.equal(stale.timedOut, true);
  });

  it("labels elapsed runs, home chips, and dispatch arrivals", () => {
    const startedAt = "2026-12-23T14:00:00.000Z";
    const nowMs = Date.parse(startedAt) + 125_000;
    assert.equal(liveRunElapsedLabel(startedAt, Date.parse(startedAt) + 12_000), "12s");
    assert.equal(liveRunElapsedLabel(startedAt, nowMs), "2m");
    assert.equal(
      liveRunQuestLabel({ routineName: "Morning brief", startedAt }, nowMs),
      "On a run: Morning brief · 2m",
    );
    const running = [
      {
        botId: "pip",
        botName: "Pip",
        status: "running" as const,
        routineId: null,
        routineName: "Morning brief",
        startedAt,
        finishedAt: null,
        lastDispatchAt: null,
        updatedAt: startedAt,
      },
    ];
    assert.equal(homeLiveChipLabel(running, nowMs), "Pip on a run · 2m");
    assert.equal(
      homeLiveChipLabel(
        [
          running[0]!,
          { ...running[0]!, botId: "mara", botName: "Mara" },
        ],
        nowMs,
      ),
      "2 bots on a run",
    );
    assert.deepEqual(liveStatusArrivals(null, running), []);
    assert.deepEqual(
      liveStatusArrivals(running, [{ ...running[0]!, status: "idle", lastDispatchAt: "2026-12-23T14:04:00.000Z" }]),
      ["pip"],
    );
  });
});

describe("live status endpoints", () => {
  it("rejects an unauthenticated POST and upserts running then idle", async () => {
    await withLiveDb(async () => {
      const denied = await handleBotStatusPost(
        new Request("https://grove.test/api/bots/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ botId: "pip", status: "running" }),
        }),
      );
      assert.equal(denied.status, 401);

      const started = await handleBotStatusPost(
        new Request("https://grove.test/api/bots/status", {
          method: "POST",
          headers: syncHeaders(""),
          body: JSON.stringify({
            botId: "pip",
            botName: "Pip",
            routineId: "pip-brief",
            routineName: "Morning brief",
            status: "running",
            at: "2026-12-23T14:00:00.000Z",
          }),
        }),
      );
      assert.equal(started.status, 200);
      const startedBody = (await started.json()) as {
        ok: boolean;
        status: { botId: string; status: string; routineName: string; startedAt: string };
      };
      assert.equal(startedBody.ok, true);
      assert.equal(startedBody.status.botId, "pip");
      assert.equal(startedBody.status.status, "running");
      assert.equal(startedBody.status.routineName, "Morning brief");
      assert.equal(startedBody.status.startedAt, "2026-12-23T14:00:00.000Z");

      const idle = await handleBotStatusPost(
        new Request("https://grove.test/api/bots/status", {
          method: "POST",
          headers: syncHeaders(""),
          body: JSON.stringify({ botId: "pip", status: "idle", at: "2026-12-23T14:06:00.000Z" }),
        }),
      );
      const idleBody = (await idle.json()) as {
        ok: boolean;
        status: { status: string; routineId: string; routineName: string; finishedAt: string };
      };
      assert.equal(idleBody.ok, true);
      assert.equal(idleBody.status.status, "idle");
      assert.equal(idleBody.status.routineId, "pip-brief");
      assert.equal(idleBody.status.routineName, "Morning brief");
      assert.equal(idleBody.status.finishedAt, "2026-12-23T14:06:00.000Z");
    });
  });

  it("accepts an optional matching HMAC and rejects a bad signature", async () => {
    await withLiveDb(async () => {
      const body = JSON.stringify({ botId: "mara", botName: "Mara", status: "running" });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = createHmac("sha256", SECRET).update(`${timestamp}.${body}`).digest("hex");
      const ok = await handleBotStatusPost(
        new Request("https://grove.test/api/bots/status", {
          method: "POST",
          headers: syncHeaders(body, { "x-grove-signature": `t=${timestamp},v1=${signature}` }),
          body,
        }),
      );
      assert.equal(ok.status, 200);

      const bad = await handleBotStatusPost(
        new Request("https://grove.test/api/bots/status", {
          method: "POST",
          headers: syncHeaders(body, { "x-grove-signature": `t=${timestamp},v1=${"0".repeat(64)}` }),
          body,
        }),
      );
      assert.equal(bad.status, 401);
    });
  });

  it("returns running bots and flips a stale run to idle on GET", async () => {
    await withLiveDb(async () => {
      const freshStart = new Date(Date.now() - 4 * 60_000).toISOString();
      const staleStart = new Date(Date.now() - LIVE_STATUS_STALE_RUN_MS - 5_000).toISOString();
      await writeBotLiveStatus({
        botId: "pip",
        botName: "Pip",
        routineId: "pip-brief",
        routineName: "Morning brief",
        status: "running",
        at: freshStart,
      });
      await writeBotLiveStatus({
        botId: "otto",
        botName: "Otto",
        routineId: "otto-ops",
        routineName: "Ops sweep",
        status: "running",
        at: staleStart,
      });

      const response = await handleBotStatusGet(new Request("https://grove.test/api/bots/status"));
      assert.equal(response.status, 200);
      const body = (await response.json()) as {
        ok: boolean;
        serverTime: string;
        statuses: Array<{ botId: string; status: string; timedOut?: boolean; routineName: string | null }>;
      };
      assert.equal(body.ok, true);
      assert.ok(body.serverTime);
      const pip = body.statuses.find((row) => row.botId === "pip");
      const otto = body.statuses.find((row) => row.botId === "otto");
      assert.equal(pip?.status, "running");
      assert.equal(pip?.timedOut, false);
      assert.equal(otto?.status, "idle");
      assert.equal(otto?.timedOut, true);
      assert.equal(otto?.routineName, "Ops sweep");
    });
  });

  it("auto-finishes a running bot when dispatch sync lands a report", async () => {
    await withLiveDb(async () => {
      await writeBotLiveStatus({
        botId: "pip",
        botName: "Pip",
        routineId: "pip-brief",
        routineName: "Morning brief",
        status: "running",
        at: "2026-12-23T14:00:00.000Z",
      });

      const sync = await handleDispatchSyncPost(
        new Request("https://grove.test/api/bots/dispatches/sync", {
          method: "POST",
          headers: syncHeaders(""),
          body: JSON.stringify({
            dispatches: [
              {
                id: "pip:brief:1",
                botId: "pip",
                botName: "Pip",
                routineId: "pip-brief",
                routineName: "Morning brief",
                runAt: "2026-12-23T14:08:00.000Z",
                bodyMarkdown: "# Brief\n\nThe morning notes are ready.",
              },
            ],
          }),
        }),
      );
      assert.equal(sync.status, 200);
      const syncBody = (await sync.json()) as { ok: boolean; upsertedCount: number };
      assert.equal(syncBody.ok, true);
      assert.equal(syncBody.upsertedCount, 1);

      const listed = await listBotLiveStatuses(new Date("2026-12-23T14:09:00.000Z"));
      const pip = listed.statuses.find((row) => row.botId === "pip");
      assert.equal(pip?.status, "idle");
      assert.equal(pip?.lastDispatchAt, "2026-12-23T14:08:00.000Z");
      assert.ok(pip?.finishedAt);
    });
  });
});

describe("live status store", () => {
  it("keeps routine fields on idle writes and records the latest dispatch time", async () => {
    await withLiveDb(async () => {
      await writeBotLiveStatus({
        botId: "mara",
        botName: "Mara",
        routineId: "mara-draft",
        routineName: "Draft block",
        status: "running",
        at: "2026-12-23T15:00:00.000Z",
      });
      await upsertDispatches([
        {
          id: "mara:1",
          botId: "mara",
          botName: "Mara",
          routineId: "mara-draft",
          routineName: "Draft block",
          runAt: "2026-12-23T15:10:00.000Z",
          bodyMarkdown: "Draft moved forward.",
        },
      ]);
      await finishLiveRunsForDispatches(
        [
          {
            botId: "mara",
            botName: "Mara",
            routineId: "mara-draft",
            routineName: "Draft block",
            runAt: "2026-12-23T15:10:00.000Z",
          },
        ],
        new Date("2026-12-23T15:10:05.000Z"),
      );
      const listed = await listBotLiveStatuses(new Date("2026-12-23T15:11:00.000Z"));
      assert.equal(listed.statuses[0]?.status, "idle");
      assert.equal(listed.statuses[0]?.routineName, "Draft block");
      assert.equal(listed.statuses[0]?.lastDispatchAt, "2026-12-23T15:10:00.000Z");
    });
  });
});
