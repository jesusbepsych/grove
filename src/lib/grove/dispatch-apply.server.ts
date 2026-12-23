import type { DispatchSyncItem } from "./dispatches.ts";

/** Upsert dispatches, then flip each dispatched bot back to idle live status. */
export async function applyIncomingDispatches(
  dispatches: DispatchSyncItem[],
): Promise<{ upsertedCount: number }> {
  const { upsertDispatches } = await import("./dispatch-store.server.ts");
  const result = await upsertDispatches(dispatches);
  const { finishLiveRunsForDispatches } = await import("./live-status-store.server.ts");
  await finishLiveRunsForDispatches(dispatches);
  return result;
}
