import { MANUAL_SYNC_COOLDOWN_MS } from "./calendar-sync-trigger.ts";
import type { ManualSyncTriggerResult } from "./calendar-sync-trigger.ts";

export const DEFAULT_GROVE_SYNC_WEBHOOK_URL =
  "https://api2.cursor.sh/automations/webhook/40e396bc-3cd5-5c77-9cb6-fa788f1b1ee5";

const WEBHOOK_TIMEOUT_MS = 15_000;

type TriggerEnv = {
  GROVE_SYNC_TRIGGER_SECRET?: string;
  GROVE_SYNC_WEBHOOK_URL?: string;
};

let cooldownUntil = 0;

/** Test hook. Production cooldown is per server instance, enough to swallow a double-click. */
export function resetManualSyncTriggerForTests(): void {
  cooldownUntil = 0;
}

function readTriggerConfig(override?: TriggerEnv): { secret: string; url: string } {
  const secret = (override ? override.GROVE_SYNC_TRIGGER_SECRET : process.env.GROVE_SYNC_TRIGGER_SECRET)?.trim() ?? "";
  const url =
    (override ? override.GROVE_SYNC_WEBHOOK_URL : process.env.GROVE_SYNC_WEBHOOK_URL)?.trim() ||
    DEFAULT_GROVE_SYNC_WEBHOOK_URL;
  return { secret, url };
}

/**
 * Ask the Google Calendar routine to run now.
 * Missing configuration and webhook failures stay structured — they do not throw.
 */
export async function triggerGroveSyncWebhook(options?: {
  now?: number;
  fetchImpl?: typeof fetch;
  env?: TriggerEnv;
}): Promise<ManualSyncTriggerResult> {
  const { secret, url } = readTriggerConfig(options?.env);
  if (!secret) return { triggered: false, reason: "missing_secret" };

  const now = options?.now ?? Date.now();
  if (now < cooldownUntil) {
    return { triggered: false, reason: "cooldown", retryAfterMs: cooldownUntil - now };
  }

  const requestedAt = new Date(now).toISOString();
  cooldownUntil = now + MANUAL_SYNC_COOLDOWN_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({ source: "grove-manual-sync", requestedAt }),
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
