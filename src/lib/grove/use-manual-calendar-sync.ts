import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { triggerManualCalendarSync, type CalendarSyncResult } from "./calendar.functions";
import {
  MANUAL_SYNC_POLL_MS,
  manualSyncBaseline,
  manualSyncNotice,
  nextManualSyncPoll,
  pickSyncStamp,
  type ManualSyncPhase,
} from "./calendar-sync-trigger";
import { isStaticPagesRuntime } from "./google-calendar";
import { useGrove } from "./store";

export type ManualSyncSnapshot = {
  phase: ManualSyncPhase;
  label: string;
  detail: string;
};

const IDLE: ManualSyncSnapshot = { phase: "idle", label: "", detail: "" };

let snapshot: ManualSyncSnapshot = IDLE;
const listeners = new Set<() => void>();
let pollTimer: ReturnType<typeof setInterval> | null = null;
let clearTimer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeStore: (() => void) | null = null;
let requestInFlight = false;
let noticeId = 0;
let baseline = "";
let startedAt = 0;

function emit(next: ManualSyncSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

function cancelClear() {
  noticeId += 1;
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = null;
}

function clearLater(ms: number) {
  const id = ++noticeId;
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = setTimeout(() => {
    if (noticeId === id) emit(IDLE);
  }, ms);
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  unsubscribeStore?.();
  unsubscribeStore = null;
}

function finishWaiting(next: ManualSyncSnapshot, clearAfterMs?: number) {
  stopPolling();
  cancelClear();
  emit(next);
  if (clearAfterMs && clearAfterMs > 0) clearLater(clearAfterMs);
}

function observedSyncStamp(client: QueryClient): string {
  const cached = client.getQueriesData<CalendarSyncResult>({ queryKey: ["gcal"] }).map(([, data]) => data?.lastSyncedAt);
  return pickSyncStamp([useGrove.getState().lastSyncedAt, ...cached]);
}

function beginPolling(client: QueryClient) {
  stopPolling();
  const decide = () =>
    nextManualSyncPoll({
      baseline,
      lastSyncedAt: observedSyncStamp(client),
      startedAt,
      now: Date.now(),
    });
  const apply = (decision: ReturnType<typeof decide>) => {
    if (decision === "settled") {
      finishWaiting(IDLE);
      return true;
    }
    if (decision === "timeout") {
      finishWaiting(
        {
          phase: "idle",
          label: "",
          detail: "Sync was requested. New days show up when the routine finishes.",
        },
        12_000,
      );
      return true;
    }
    return false;
  };
  if (apply(decide())) return;
  unsubscribeStore = useGrove.subscribe(() => {
    apply(decide());
  });
  pollTimer = setInterval(() => {
    if (apply(decide())) return;
    void client.invalidateQueries({ queryKey: ["gcal"] });
  }, MANUAL_SYNC_POLL_MS);
}

export async function startManualCalendarSync(client: QueryClient): Promise<void> {
  if (isStaticPagesRuntime()) return;
  if (requestInFlight || snapshot.phase === "syncing") return;

  requestInFlight = true;
  const before = observedSyncStamp(client);
  cancelClear();
  stopPolling();
  emit({
    phase: "syncing",
    label: "Syncing…",
    detail: "Asking Google Calendar for the latest days.",
  });
  const refreshed = client.invalidateQueries({ queryKey: ["gcal"] }).catch(() => undefined);
  try {
    const result = await triggerManualCalendarSync();
    await refreshed;
    if (!result.triggered) {
      const clearAfterMs =
        result.reason === "cooldown" ? result.retryAfterMs : result.reason === "webhook_error" ? 12_000 : undefined;
      finishWaiting(manualSyncNotice(result), clearAfterMs);
      return;
    }
    const decision = manualSyncBaseline(before, observedSyncStamp(client));
    if (decision.settled) {
      finishWaiting(IDLE);
      return;
    }
    baseline = decision.baseline;
    startedAt = Date.now();
    beginPolling(client);
  } catch {
    await refreshed;
    finishWaiting(
      {
        phase: "error",
        label: "Sync didn't start",
        detail: "Couldn't start a live sync. The calendar still shows the last saved days.",
      },
      12_000,
    );
  } finally {
    requestInFlight = false;
  }
}

export function useManualCalendarSync() {
  const client = useQueryClient();
  const current = useSyncExternalStore(subscribe, getSnapshot, () => IDLE);
  return {
    ...current,
    start: () => startManualCalendarSync(client),
  };
}
