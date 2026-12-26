import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  DEFAULT_GROVE_MAILROOM_WEBHOOK_URL,
  enqueueMailroomActionsWebhook,
  triggerMailroomActionsWebhook,
} from "./mail-actions-trigger.server.ts";
import type { MailroomActionWebhookPayload } from "./mail-actions-trigger.ts";

const NOW = Date.parse("2026-12-24T03:22:00.000Z");
const SECRET = "grove-sync-secret";

const PAYLOAD: MailroomActionWebhookPayload = {
  event: "mailroom_action",
  actionType: "mark_read",
  accountId: "jesusschool711@gmail.com",
  messageId: "msg-1",
  queuedAt: "2026-12-24T03:22:00.000Z",
  actionId: "act-1",
};

type Call = { url: string; init: RequestInit | undefined };

function jsonResponse(status: number): Response {
  return new Response(JSON.stringify({ ok: status < 400 }), { status });
}

describe("mailroom actions trigger", () => {
  it("returns missing_secret and does not call the webhook when GROVE_SYNC_SECRET is unset", async () => {
    const calls: Call[] = [];
    const result = await triggerMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env: { GROVE_SYNC_SECRET: "  " },
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init });
        return jsonResponse(200);
      },
    });
    assert.deepEqual(result, {
      triggered: false,
      reason: "missing_secret",
      message: "GROVE_SYNC_SECRET is not configured.",
    });
    assert.equal(calls.length, 0);
  });

  it("posts the Mailroom webhook with a Stripe-style HMAC signature and action metadata", async () => {
    const calls: Call[] = [];
    const result = await triggerMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env: { GROVE_SYNC_SECRET: SECRET },
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init });
        return jsonResponse(200);
      },
    });
    assert.deepEqual(result, { triggered: true, queuedAt: "2026-12-24T03:22:00.000Z" });
    assert.equal(calls.length, 1);
    assert.equal(
      DEFAULT_GROVE_MAILROOM_WEBHOOK_URL,
      "https://api2.cursor.sh/automations/webhook/6947a38c-ccc4-5e53-b65c-de4aa4631a7d",
    );
    assert.equal(calls[0]?.url, DEFAULT_GROVE_MAILROOM_WEBHOOK_URL);
    const headers = calls[0]?.init?.headers as Record<string, string>;
    const rawBody = String(calls[0]?.init?.body);
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(headers.Authorization, undefined);
    assert.equal("Authorization" in headers, false);
    assert.equal(calls[0]?.init?.method, "POST");
    assert.equal(
      rawBody,
      JSON.stringify({
        event: "mailroom_action",
        actionType: "mark_read",
        accountId: "jesusschool711@gmail.com",
        messageId: "msg-1",
        queuedAt: "2026-12-24T03:22:00.000Z",
        actionId: "act-1",
      }),
    );
    const match = /^t=(\d+),v1=([0-9a-f]+)$/.exec(headers["x-grove-signature"] ?? "");
    assert.ok(match);
    const timestamp = match[1];
    const signature = match[2];
    const expected = createHmac("sha256", SECRET).update(`${timestamp}.${rawBody}`).digest("hex");
    assert.equal(signature, expected);
    assert.equal(headers["x-grove-signature"], `t=${timestamp},v1=${expected}`);
  });

  it("uses GROVE_MAILROOM_WEBHOOK_URL when it is set", async () => {
    const calls: Call[] = [];
    await triggerMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env: {
        GROVE_SYNC_SECRET: SECRET,
        GROVE_MAILROOM_WEBHOOK_URL: " https://example.test/mailroom-hook ",
      },
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init });
        return jsonResponse(200);
      },
    });
    assert.equal(calls[0]?.url, "https://example.test/mailroom-hook");
  });

  it("keeps webhook failures structured instead of throwing", async () => {
    const env = { GROVE_SYNC_SECRET: SECRET };
    const failed = await triggerMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env,
      fetchImpl: async () => jsonResponse(502),
    });
    assert.deepEqual(failed, { triggered: false, reason: "webhook_error", status: 502 });

    const thrown = await triggerMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env,
      fetchImpl: async () => {
        throw new TypeError("network down");
      },
    });
    assert.deepEqual(thrown, { triggered: false, reason: "webhook_error" });
  });

  it("returns immediately while the webhook is still in flight, and swallows a later failure", async () => {
    let release: ((value: Response) => void) | undefined;
    const hanging: typeof fetch = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const started = Date.now();
    enqueueMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env: { GROVE_SYNC_SECRET: SECRET },
      fetchImpl: hanging,
    });
    assert.ok(Date.now() - started < 50);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(typeof release, "function");
    release?.(jsonResponse(500));
    await new Promise((resolve) => setTimeout(resolve, 20));

    enqueueMailroomActionsWebhook(PAYLOAD, {
      now: NOW,
      env: { GROVE_SYNC_SECRET: SECRET },
      fetchImpl: async () => {
        throw new TypeError("network down");
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  it("queues Mailroom actions through the non-blocking webhook helper", () => {
    const store = readFileSync(new URL("./mail-store.server.ts", import.meta.url), "utf8");
    const route = readFileSync(new URL("../../routes/api/mail/action.ts", import.meta.url), "utf8");
    assert.match(store, /noteMailroomWebhookPending/);
    assert.match(store, /event: "mailroom_action"/);
    assert.doesNotMatch(route, /await triggerMailroomActionsWebhook/);
    assert.match(route, /readMailActionsInput/);
  });
});
