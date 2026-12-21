/** How long a manual sync waits for the routine to write a newer `lastSyncedAt`. */
export const MANUAL_SYNC_WAIT_MS = 90_000;

/** How often the open calendar re-reads Postgres while that wait is running. */
export const MANUAL_SYNC_POLL_MS = 5_000;

/** Duplicate clicks inside this window do not start another routine run. */
export const MANUAL_SYNC_COOLDOWN_MS = 45_000;

export type ManualSyncTriggerResult =
  | { triggered: true; requestedAt: string }
  | { triggered: false; reason: "missing_secret" }
  | { triggered: false; reason: "cooldown"; retryAfterMs: number }
  | { triggered: false; reason: "webhook_error"; status?: number };

export type ManualSyncPhase = "idle" | "syncing" | "cooldown" | "missing_secret" | "error";

export type ManualSyncNotice = {
  phase: Exclude<ManualSyncPhase, "idle">;
  label: string;
  detail: string;
};

/** True when a newer routine write has landed since the click. */
export function syncStampAdvanced(previous: string, next: string): boolean {
  const current = next.trim();
  if (!current) return false;
  return current !== previous.trim();
}

/** Newest non-empty sync stamp. ISO timestamps sort lexicographically. */
export function pickSyncStamp(stamps: Array<string | null | undefined>): string {
  let latest = "";
  for (const stamp of stamps) {
    const value = stamp?.trim() ?? "";
    if (value > latest) latest = value;
  }
  return latest;
}

/**
 * The reload that runs with the click can surface a stamp Postgres already had.
 * That is the baseline, not proof the routine finished. A stamp that moves
 * during that reload, when we already knew the previous one, means the write
 * landed before polling started.
 */
export function manualSyncBaseline(before: string, afterReload: string): { settled: boolean; baseline: string } {
  const baseline = pickSyncStamp([before, afterReload]);
  if (before.trim() && syncStampAdvanced(before, afterReload)) return { settled: true, baseline };
  return { settled: false, baseline };
}

/**
 * While a manual sync is in flight: stop once Postgres has a new stamp,
 * give up at the wait limit, otherwise reload.
 */
export function nextManualSyncPoll(input: {
  baseline: string;
  lastSyncedAt: string;
  startedAt: number;
  now: number;
  waitMs?: number;
}): "refresh" | "settled" | "timeout" {
  if (syncStampAdvanced(input.baseline, input.lastSyncedAt)) return "settled";
  const waitMs = input.waitMs ?? MANUAL_SYNC_WAIT_MS;
  if (input.now - input.startedAt >= waitMs) return "timeout";
  return "refresh";
}

export function manualSyncNotice(result: ManualSyncTriggerResult): ManualSyncNotice {
  if (result.triggered) {
    return {
      phase: "syncing",
      label: "Syncing…",
      detail: "Asking Google Calendar for the latest days.",
    };
  }
  if (result.reason === "missing_secret") {
    return {
      phase: "missing_secret",
      label: "Sync key needed",
      detail: "Manual sync needs its webhook key before it can run.",
    };
  }
  if (result.reason === "cooldown") {
    const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    return {
      phase: "cooldown",
      label: `Wait ${seconds}s`,
      detail: `A sync just started. Try again in ${seconds}s.`,
    };
  }
  return {
    phase: "error",
    label: "Sync didn't start",
    detail: "Couldn't start a live sync. The calendar still shows the last saved days.",
  };
}
