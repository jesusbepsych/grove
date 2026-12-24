import { createHmac } from "node:crypto";
import type { MailroomActionWebhookPayload, MailroomActionsTriggerResult } from "./mail-actions-trigger.ts";

export const DEFAULT_GROVE_MAILROOM_WEBHOOK_URL =
  "https://api2.cursor.sh/automations/webhook/6947a38c-ccc4-5e53-b65c-de4aa4631a7d";

const WEBHOOK_TIMEOUT_MS = 5_000;
const MISSING_SYNC_SECRET = "GROVE_SYNC_SECRET is not configured.";

type TriggerEnv = {
  GROVE_SYNC_SECRET?: string;
  GROVE_MAILROOM_WEBHOOK_URL?: string;
};

export type MailroomTriggerOptions = {
  now?: number;
  fetchImpl?: typeof fetch;
  env?: TriggerEnv;
};

function readTriggerConfig(override?: TriggerEnv): { secret: string; url: string } {
  const secret = (override ? override.GROVE_SYNC_SECRET : process.env.GROVE_SYNC_SECRET)?.trim() ?? "";
  const url =
    (override ? override.GROVE_MAILROOM_WEBHOOK_URL : process.env.GROVE_MAILROOM_WEBHOOK_URL)?.trim() ||
    DEFAULT_GROVE_MAILROOM_WEBHOOK_URL;
  return { secret, url };
}

/**
 * Ask the Grove Mailroom Actions routine to apply pending Gmail changes now.
 * Signs the POST with GROVE_SYNC_SECRET. Missing configuration and webhook
 * failures stay structured — they do not throw.
 */
export async function triggerMailroomActionsWebhook(
  payload: MailroomActionWebhookPayload,
  options?: MailroomTriggerOptions,
): Promise<MailroomActionsTriggerResult> {
  const { secret, url } = readTriggerConfig(options?.env);
  if (!secret) return { triggered: false, reason: "missing_secret", message: MISSING_SYNC_SECRET };

  const queuedAt = payload.queuedAt || new Date(options?.now ?? Date.now()).toISOString();
  const fetchImpl = options?.fetchImpl ?? fetch;
  const rawBody = JSON.stringify({
    event: "mailroom_action",
    actionType: payload.actionType,
    accountId: payload.accountId,
    messageId: payload.messageId,
    queuedAt,
    ...(payload.actionId ? { actionId: payload.actionId } : {}),
  });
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
    return { triggered: true, queuedAt };
  } catch {
    return { triggered: false, reason: "webhook_error" };
  }
}

/**
 * Start the signed Mailroom webhook without waiting for it.
 * Queueing a Mailroom action must stay fast even if the routine is slow or down.
 */
export function enqueueMailroomActionsWebhook(
  payload: MailroomActionWebhookPayload,
  options?: MailroomTriggerOptions,
): void {
  void triggerMailroomActionsWebhook(payload, options).catch(() => undefined);
}
