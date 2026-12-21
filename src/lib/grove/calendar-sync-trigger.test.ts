import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  MANUAL_SYNC_COOLDOWN_MS,
  MANUAL_SYNC_WAIT_MS,
  manualSyncBaseline,
  manualSyncNotice,
  nextManualSyncPoll,
  syncStampAdvanced,
} from "./calendar-sync-trigger.ts";
import {
  DEFAULT_GROVE_SYNC_WEBHOOK_URL,
  resetManualSyncTriggerForTests,
  triggerGroveSyncWebhook,
} from "./calendar-sync-trigger.server.ts";

const NOW = Date.parse("2026-12-21T12:00:00.000Z");
const SECRET = "grove-sync-secret";

type Call = { url: string; init: RequestInit | undefined };

function jsonResponse(status: number): Response {
  return new Response(JSON.stringify({ ok: status < 400 }), { status });
}

describe("manual sync trigger", () => {
  let calls: Call[];

  beforeEach(() => {
    resetManualSyncTriggerForTests();
    calls = [];
  });

  function fetchImpl(status = 200): typeof fetch {
    return async (url, init) => {
      calls.push({ url: String(url), init });
      return jsonResponse(status);
    };
  }

  it("returns missing_secret and does not call the webhook when GROVE_SYNC_SECRET is unset", async () => {
    const result = await triggerGroveSyncWebhook({
      now: NOW,
      env: { GROVE_SYNC_SECRET: "  " },
      fetchImpl: fetchImpl(),
    });
    assert.deepEqual(result, {
      triggered: false,
      reason: "missing_secret",
      message: "GROVE_SYNC_SECRET is not configured.",
    });
    assert.equal(calls.length, 0);
  });

  it("posts the routine webhook with a Stripe-style HMAC signature and a small body", async () => {
    const result = await triggerGroveSyncWebhook({
      now: NOW,
      env: { GROVE_SYNC_SECRET: SECRET },
      fetchImpl: fetchImpl(),
    });
    assert.deepEqual(result, { triggered: true, requestedAt: "2026-12-21T12:00:00.000Z" });
    assert.equal(calls.length, 1);
    assert.equal(
      DEFAULT_GROVE_SYNC_WEBHOOK_URL,
      "https://api2.cursor.sh/automations/webhook/40e396bc-3cd5-5c77-9cb6-fa788f1b1ee5",
    );
    assert.equal(calls[0]?.url, DEFAULT_GROVE_SYNC_WEBHOOK_URL);
    const headers = calls[0]?.init?.headers as Record<string, string>;
    const rawBody = String(calls[0]?.init?.body);
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(headers.Authorization, undefined);
    assert.equal("Authorization" in headers, false);
    assert.equal(calls[0]?.init?.method, "POST");
    assert.equal(
      rawBody,
      JSON.stringify({ source: "grove-manual-sync", requestedAt: "2026-12-21T12:00:00.000Z" }),
    );
    const match = /^t=(\d+),v1=([0-9a-f]+)$/.exec(headers["x-grove-signature"] ?? "");
    assert.ok(match);
    const timestamp = match[1];
    const signature = match[2];
    const expected = createHmac("sha256", SECRET).update(`${timestamp}.${rawBody}`).digest("hex");
    assert.equal(signature, expected);
    assert.equal(headers["x-grove-signature"], `t=${timestamp},v1=${expected}`);
  });

  it("uses GROVE_SYNC_WEBHOOK_URL when it is set", async () => {
    await triggerGroveSyncWebhook({
      now: NOW,
      env: {
        GROVE_SYNC_SECRET: SECRET,
        GROVE_SYNC_WEBHOOK_URL: " https://example.test/hook ",
      },
      fetchImpl: fetchImpl(),
    });
    assert.equal(calls[0]?.url, "https://example.test/hook");
  });

  it("cools down duplicate triggers and allows another run after the window", async () => {
    const env = { GROVE_SYNC_SECRET: SECRET };
    const fetch = fetchImpl();
    assert.equal((await triggerGroveSyncWebhook({ now: NOW, env, fetchImpl: fetch })).triggered, true);
    const blocked = await triggerGroveSyncWebhook({ now: NOW + 1_000, env, fetchImpl: fetch });
    assert.deepEqual(blocked, { triggered: false, reason: "cooldown", retryAfterMs: MANUAL_SYNC_COOLDOWN_MS - 1_000 });
    const again = await triggerGroveSyncWebhook({ now: NOW + MANUAL_SYNC_COOLDOWN_MS, env, fetchImpl: fetch });
    assert.equal(again.triggered, true);
    assert.equal(calls.length, 2);
  });

  it("keeps the cooldown when the webhook responds with an error", async () => {
    const env = { GROVE_SYNC_SECRET: SECRET };
    const fetch = fetchImpl(502);
    const failed = await triggerGroveSyncWebhook({ now: NOW, env, fetchImpl: fetch });
    assert.deepEqual(failed, { triggered: false, reason: "webhook_error", status: 502 });
    const blocked = await triggerGroveSyncWebhook({ now: NOW + 1_000, env, fetchImpl: fetch });
    assert.equal(blocked.triggered, false);
    if (!blocked.triggered) assert.equal(blocked.reason, "cooldown");
    assert.equal(calls.length, 1);
  });

  it("lets a network failure be retried and holds the cooldown after an abort", async () => {
    const env = { GROVE_SYNC_SECRET: SECRET };
    let mode: "throw" | "abort" | "ok" = "throw";
    const request: typeof globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      if (mode === "throw") throw new TypeError("network down");
      if (mode === "abort") {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }
      return jsonResponse(200);
    };
    const failed = await triggerGroveSyncWebhook({ now: NOW, env, fetchImpl: request });
    assert.deepEqual(failed, { triggered: false, reason: "webhook_error" });
    mode = "abort";
    const aborted = await triggerGroveSyncWebhook({ now: NOW, env, fetchImpl: request });
    assert.equal(aborted.triggered, false);
    if (!aborted.triggered) assert.equal(aborted.reason, "webhook_error");
    const blocked = await triggerGroveSyncWebhook({ now: NOW + 1_000, env, fetchImpl: request });
    assert.equal(blocked.triggered, false);
    if (!blocked.triggered) assert.equal(blocked.reason, "cooldown");
    assert.equal(calls.length, 2);
  });
});

describe("manual sync wait", () => {
  it("treats a changed sync stamp as fresh data", () => {
    assert.equal(syncStampAdvanced("", ""), false);
    assert.equal(syncStampAdvanced("2026-12-21T12:00:00.000Z", "2026-12-21T12:00:00.000Z"), false);
    assert.equal(syncStampAdvanced("", "2026-12-21T12:00:00.000Z"), true);
    assert.equal(syncStampAdvanced("2026-12-21T12:00:00.000Z", "2026-12-21T12:05:00.000Z"), true);
  });

  it("keeps an already stored stamp as the baseline when the first reload fills it in", () => {
    assert.deepEqual(manualSyncBaseline("", "2026-12-21T12:00:00.000Z"), {
      settled: false,
      baseline: "2026-12-21T12:00:00.000Z",
    });
    assert.deepEqual(manualSyncBaseline("2026-12-21T12:00:00.000Z", "2026-12-21T12:00:00.000Z"), {
      settled: false,
      baseline: "2026-12-21T12:00:00.000Z",
    });
    assert.deepEqual(manualSyncBaseline("2026-12-21T12:00:00.000Z", "2026-12-21T12:05:00.000Z"), {
      settled: true,
      baseline: "2026-12-21T12:05:00.000Z",
    });
    assert.deepEqual(manualSyncBaseline("2026-12-21T12:00:00.000Z", ""), {
      settled: false,
      baseline: "2026-12-21T12:00:00.000Z",
    });
  });

  it("polls until the stamp moves or the wait elapses", () => {
    const baseline = "2026-12-21T12:00:00.000Z";
    assert.equal(
      nextManualSyncPoll({ baseline, lastSyncedAt: baseline, startedAt: NOW, now: NOW + 5_000 }),
      "refresh",
    );
    assert.equal(
      nextManualSyncPoll({
        baseline,
        lastSyncedAt: "2026-12-21T12:01:00.000Z",
        startedAt: NOW,
        now: NOW + MANUAL_SYNC_WAIT_MS,
      }),
      "settled",
    );
    assert.equal(
      nextManualSyncPoll({ baseline, lastSyncedAt: baseline, startedAt: NOW, now: NOW + MANUAL_SYNC_WAIT_MS }),
      "timeout",
    );
  });

  it("describes cooldown, a missing key, and a webhook failure without throwing", () => {
    assert.equal(manualSyncNotice({ triggered: true, requestedAt: "2026-12-21T12:00:00.000Z" }).label, "Syncing…");
    const missing = manualSyncNotice({
      triggered: false,
      reason: "missing_secret",
      message: "GROVE_SYNC_SECRET is not configured.",
    });
    assert.equal(missing.phase, "missing_secret");
    assert.equal(missing.label, "Sync isn't configured");
    assert.equal(missing.detail, "GROVE_SYNC_SECRET is not configured.");
    assert.equal(manualSyncNotice({ triggered: false, reason: "cooldown", retryAfterMs: 1500 }).label, "Wait 2s");
    assert.equal(manualSyncNotice({ triggered: false, reason: "webhook_error", status: 500 }).phase, "error");
  });
});
