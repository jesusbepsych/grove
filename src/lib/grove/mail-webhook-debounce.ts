/** Quiet window after the latest queued Mailroom action before the webhook fires. */
export const MAILROOM_WEBHOOK_DEBOUNCE_MS = 8_000;

/** Longest a burst may delay the webhook after the first queued action. */
export const MAILROOM_WEBHOOK_MAX_DELAY_MS = 30_000;

/** Minimum gap between successful Mailroom webhook sends. */
export const MAILROOM_WEBHOOK_MIN_INTERVAL_MS = 10_000;

/** How long a flush claim stays exclusive if the sender crashes mid-request. */
export const MAILROOM_WEBHOOK_FLUSH_LOCK_MS = 15_000;

export type MailroomWebhookSchedule = {
  pendingSince: number;
  dueAt: number;
};

export function nextMailroomWebhookDueAt(options: {
  now: number;
  pendingSince: number | null;
  lastSentAt: number | null;
}): MailroomWebhookSchedule {
  const pendingSince = options.pendingSince ?? options.now;
  const debounceDue = options.now + MAILROOM_WEBHOOK_DEBOUNCE_MS;
  const maxDue = pendingSince + MAILROOM_WEBHOOK_MAX_DELAY_MS;
  let dueAt = Math.min(debounceDue, maxDue);
  if (options.lastSentAt != null) {
    dueAt = Math.max(dueAt, options.lastSentAt + MAILROOM_WEBHOOK_MIN_INTERVAL_MS);
  }
  return { pendingSince, dueAt };
}

export function mailroomWebhookFlushReady(options: {
  now: number;
  pendingSince: number | null;
  dueAt: number | null;
  lastSentAt: number | null;
  flushLockUntil: number | null;
}): boolean {
  if (options.pendingSince == null || options.dueAt == null) return false;
  if (options.now < options.dueAt) return false;
  if (options.flushLockUntil != null && options.now < options.flushLockUntil) return false;
  if (options.lastSentAt != null && options.now < options.lastSentAt + MAILROOM_WEBHOOK_MIN_INTERVAL_MS) {
    return false;
  }
  return true;
}
