import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import type { Sql } from "../db.ts";
import {
  MAILROOM_WEBHOOK_DEBOUNCE_MS,
  MAILROOM_WEBHOOK_MAX_DELAY_MS,
  MAILROOM_WEBHOOK_MIN_INTERVAL_MS,
  mailroomWebhookFlushReady,
  nextMailroomWebhookDueAt,
} from "./mail-webhook-debounce.ts";
import { DEFAULT_GROVE_MAILROOM_WEBHOOK_URL } from "./mail-actions-trigger.server.ts";

const SECRET = "grove-sync-secret";
const START = Date.parse("2026-12-24T03:22:00.000Z");

type Call = { url: string; init: RequestInit | undefined };

function toSql(pg: PGlite): Sql {
  const sql = (async () => {
    throw new Error("tagged SQL is unused in this test");
  }) as unknown as Sql;
  sql.query = async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows;
  return sql;
}

function jsonResponse(status: number): Response {
  return new Response(JSON.stringify({ ok: status < 400 }), { status });
}

async function withMailDb(run: (ctx: {
  store: typeof import("./mail-store.server.ts");
  debounce: typeof import("./mail-webhook-debounce.server.ts");
  calls: Call[];
  setStatus: (status: number) => void;
}) => Promise<void>): Promise<void> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0011_mail_webhook_debounce.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0012_mail_character_names.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  const store = await import("./mail-store.server.ts");
  const owner = await import("./grove-owner.server.ts");
  const debounce = await import("./mail-webhook-debounce.server.ts");
  store.setMailSqlForTests(sql);
  owner.setGroveOwnerSqlForTests(sql);
  debounce.setMailWebhookNotifyForTests(true);
  debounce.setMailWebhookScheduleForTests(false);
  debounce.setMailWebhookNowForTests(START);
  const calls: Call[] = [];
  let status = 200;
  debounce.setMailWebhookTriggerForTests({
    env: { GROVE_SYNC_SECRET: SECRET },
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), init });
      return jsonResponse(status);
    },
  });

  await store.applyMailSync({
    accounts: [{ email: "jesusschool711@gmail.com", connected: true }],
    messages: Array.from({ length: 20 }, (_, index) => ({
      accountEmail: "jesusschool711@gmail.com",
      externalId: `g-${index + 1}`,
      subject: `Letter ${index + 1}`,
      snippet: "Hello",
      receivedAt: `2026-12-22T${String(index).padStart(2, "0")}:00:00.000Z`,
      isUnread: true,
    })),
    appliedActionIds: [],
  });

  try {
    await run({
      store,
      debounce,
      calls,
      setStatus: (next) => {
        status = next;
      },
    });
  } finally {
    debounce.resetMailWebhookDebounceForTests();
    store.setMailSqlForTests(null);
    owner.setGroveOwnerSqlForTests(null);
    await pg.close();
  }
}

describe("mailroom webhook debounce timing", () => {
  it("pushes the due time back by eight seconds, but never past thirty seconds", () => {
    const first = nextMailroomWebhookDueAt({ now: START, pendingSince: null, lastSentAt: null });
    assert.equal(first.pendingSince, START);
    assert.equal(first.dueAt, START + MAILROOM_WEBHOOK_DEBOUNCE_MS);

    const pushed = nextMailroomWebhookDueAt({
      now: START + 7_000,
      pendingSince: first.pendingSince,
      lastSentAt: null,
    });
    assert.equal(pushed.dueAt, START + 7_000 + MAILROOM_WEBHOOK_DEBOUNCE_MS);

    const capped = nextMailroomWebhookDueAt({
      now: START + 29_000,
      pendingSince: first.pendingSince,
      lastSentAt: null,
    });
    assert.equal(capped.dueAt, START + MAILROOM_WEBHOOK_MAX_DELAY_MS);
  });

  it("keeps a ten-second minimum interval between sends", () => {
    const next = nextMailroomWebhookDueAt({
      now: START + 9_000,
      pendingSince: null,
      lastSentAt: START + 8_000,
    });
    assert.equal(next.dueAt, START + 8_000 + MAILROOM_WEBHOOK_MIN_INTERVAL_MS);
    assert.equal(
      mailroomWebhookFlushReady({
        now: START + 17_000,
        pendingSince: START + 9_000,
        dueAt: next.dueAt,
        lastSentAt: START + 8_000,
        flushLockUntil: null,
      }),
      false,
    );
    assert.equal(
      mailroomWebhookFlushReady({
        now: START + 18_000,
        pendingSince: START + 9_000,
        dueAt: next.dueAt,
        lastSentAt: START + 8_000,
        flushLockUntil: null,
      }),
      true,
    );
  });
});

describe("mailroom webhook batching and debounce", () => {
  it("fires one webhook for a single batch request", async () => {
    await withMailDb(async ({ store, debounce, calls }) => {
      const state = await store.readMailState();
      const queued = await store.queueMailActions(
        state.messages.map((message) => ({
          accountEmail: message.accountEmail,
          messageId: message.id,
          actionType: "mark_read" as const,
        })),
      );
      assert.equal(queued.actions.length, 20);
      assert.equal(queued.state.pendingActions.length, 20);
      assert.equal(calls.length, 0);

      const waiting = await debounce.flushMailroomActionsWebhook({ now: START + 1_000 });
      assert.equal(waiting.triggered, false);
      assert.equal(calls.length, 0);

      const sent = await debounce.flushMailroomActionsWebhook({ now: START + MAILROOM_WEBHOOK_DEBOUNCE_MS });
      assert.equal(sent.triggered, true);
      assert.equal(calls.length, 1);
      const rawBody = String(calls[0]?.init?.body);
      const body = JSON.parse(rawBody) as { event: string; actionType: string; actionId?: string };
      assert.equal(body.event, "mailroom_action");
      assert.equal(body.actionType, "mark_read");
      assert.equal(body.actionId, queued.action.id);
      const headers = calls[0]?.init?.headers as Record<string, string>;
      const match = /^t=(\d+),v1=([0-9a-f]+)$/.exec(headers["x-grove-signature"] ?? "");
      assert.ok(match);
      const expected = createHmac("sha256", SECRET).update(`${match[1]}.${rawBody}`).digest("hex");
      assert.equal(headers["x-grove-signature"], `t=${match[1]},v1=${expected}`);
      assert.equal(calls[0]?.url, DEFAULT_GROVE_MAILROOM_WEBHOOK_URL);
    });
  });

  it("coalesces twenty rapid single actions into one webhook", async () => {
    await withMailDb(async ({ store, debounce, calls }) => {
      const state = await store.readMailState();
      for (const [index, message] of state.messages.entries()) {
        debounce.setMailWebhookNowForTests(START + index * 100);
        await store.queueMailAction({
          accountEmail: message.accountEmail,
          messageId: message.id,
          actionType: "mark_read",
        });
      }
      assert.equal((await store.readMailState()).pendingActions.length, 20);
      assert.equal(calls.length, 0);

      const early = await debounce.flushMailroomActionsWebhook({ now: START + 1_900 + MAILROOM_WEBHOOK_DEBOUNCE_MS - 1 });
      assert.equal(early.triggered, false);
      assert.equal(calls.length, 0);

      const sent = await debounce.flushMailroomActionsWebhook({
        now: START + 1_900 + MAILROOM_WEBHOOK_DEBOUNCE_MS,
      });
      assert.equal(sent.triggered, true);
      assert.equal(calls.length, 1);
    });
  });

  it("fires a second webhook for actions queued after the window", async () => {
    await withMailDb(async ({ store, debounce, calls }) => {
      const state = await store.readMailState();
      const first = state.messages[0];
      const second = state.messages[1];
      assert.ok(first && second);

      await store.queueMailAction({
        accountEmail: first.accountEmail,
        messageId: first.id,
        actionType: "mark_read",
      });
      const firstSend = await debounce.flushMailroomActionsWebhook({ now: START + MAILROOM_WEBHOOK_DEBOUNCE_MS });
      assert.equal(firstSend.triggered, true);
      assert.equal(calls.length, 1);

      const later = START + MAILROOM_WEBHOOK_DEBOUNCE_MS + MAILROOM_WEBHOOK_MIN_INTERVAL_MS;
      debounce.setMailWebhookNowForTests(later);
      await store.queueMailAction({
        accountEmail: second.accountEmail,
        messageId: second.id,
        actionType: "star",
      });
      const waiting = await debounce.flushMailroomActionsWebhook({ now: later + 1_000 });
      assert.equal(waiting.triggered, false);
      assert.equal(calls.length, 1);

      const secondSend = await debounce.flushMailroomActionsWebhook({
        now: later + MAILROOM_WEBHOOK_DEBOUNCE_MS,
      });
      assert.equal(secondSend.triggered, true);
      assert.equal(calls.length, 2);
      assert.equal((await store.readMailState()).pendingActions.length, 2);
    });
  });

  it("retries a failed webhook without dropping queued actions", async () => {
    await withMailDb(async ({ store, debounce, calls, setStatus }) => {
      const state = await store.readMailState();
      const first = state.messages[0];
      assert.ok(first);
      const queued = await store.queueMailAction({
        accountEmail: first.accountEmail,
        messageId: first.id,
        actionType: "mark_read",
      });

      setStatus(502);
      const failed = await debounce.flushMailroomActionsWebhook({ now: START + MAILROOM_WEBHOOK_DEBOUNCE_MS });
      assert.equal(failed.triggered, false);
      if (!failed.triggered) assert.equal(failed.reason, "webhook_error");
      assert.equal(calls.length, 1);
      assert.equal(
        (await store.readMailState()).pendingActions.some((action) => action.id === queued.action.id),
        true,
      );

      setStatus(200);
      const retried = await debounce.flushMailroomActionsWebhook({ now: START + MAILROOM_WEBHOOK_DEBOUNCE_MS + 1 });
      assert.equal(retried.triggered, true);
      assert.equal(calls.length, 2);
      assert.equal(
        (await store.readMailState()).pendingActions.some((action) => action.id === queued.action.id),
        true,
      );

      const idle = await debounce.flushMailroomActionsWebhook({ now: START + MAILROOM_WEBHOOK_DEBOUNCE_MS + 2 });
      assert.equal(idle.triggered, false);
      assert.equal(calls.length, 2);
    });
  });
});
