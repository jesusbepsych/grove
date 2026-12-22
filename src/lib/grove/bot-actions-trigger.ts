/** Duplicate clicks inside this window do not start another bot-actions run. */
export const BOT_ACTIONS_COOLDOWN_MS = 5_000;

export type BotActionsTriggerResult =
  | { triggered: true; requestedAt: string }
  | { triggered: false; reason: "missing_secret"; message: string }
  | { triggered: false; reason: "cooldown"; retryAfterMs: number }
  | { triggered: false; reason: "webhook_error"; status?: number };
