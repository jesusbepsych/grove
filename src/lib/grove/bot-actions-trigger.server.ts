import { createHmac } from "node:crypto";
import { BOT_ACTIONS_COOLDOWN_MS } from "./bot-actions-trigger.ts";
import type { BotActionsTriggerResult } from "./bot-actions-trigger.ts";

export const DEFAULT_GROVE_BOT_ACTIONS_WEBHOOK_URL =
  "https://api2.cursor.sh/automations/webhook/efb846d6-6581-5839-a518-2bb529fc96b3";

const WEBHOOK_TIMEOUT_MS = 15_000;
const MISSING_SYNC_SECRET = "GROVE_SYNC_SECRET is not configured.";

type TriggerEnv = {
  GROVE_SYNC_SECRET?: string;
  GROVE_BOT_ACTIONS_WEBHOOK_URL?: string;
};

let cooldownUntil = 0;

/** Test hook. Production cooldown is per server instance, enough to swallow a double-click. */
export function resetBotActionsTriggerForTests(): void {
  cooldownUntil = 0;
}

function readTriggerConfig(override?: TriggerEnv): { secret: string; url: string } {
  const secret = (override ? override.GROVE_SYNC_SECRET : process.env.GROVE_SYNC_SECRET)?.trim() ?? "";
  const url =
    (override ? override.GROVE_BOT_ACTIONS_WEBHOOK_URL : process.env.GROVE_BOT_ACTIONS_WEBHOOK_URL)?.trim() ||
    DEFAULT_GROVE_BOT_ACTIONS_WEBHOOK_URL;
  return { secret, url };
}

/**
 * Ask the Grok Bot actions routine to pick up pending Grove work.
 * Signs the POST with GROVE_SYNC_SECRET. Missing configuration and webhook
 * failures stay structured — they do not throw.
 */
export async function triggerBotActionsWebhook(options?: {
  now?: number;
  fetchImpl?: typeof fetch;
  env?: TriggerEnv;
}): Promise<BotActionsTriggerResult> {
  const { secret, url } = readTriggerConfig(options?.env);
  if (!secret) return { triggered: false, reason: "missing_secret", message: MISSING_SYNC_SECRET };

  const now = options?.now ?? Date.now();
  if (now < cooldownUntil) {
    return { triggered: false, reason: "cooldown", retryAfterMs: cooldownUntil - now };
  }

  const requestedAt = new Date(now).toISOString();
  cooldownUntil = now + BOT_ACTIONS_COOLDOWN_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const rawBody = JSON.stringify({ source: "grove-bot-actions", requestedAt });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-grove-signature": `t=${timestamp},v1=${signature}`,
      },
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    await response.text().catch(() => "");
    if (!response.ok) {
      return { triggered: false, reason: "webhook_error", status: response.status };
    }
    return { triggered: true, requestedAt };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    if (!aborted) cooldownUntil = 0;
    return { triggered: false, reason: "webhook_error" };
  }
}
