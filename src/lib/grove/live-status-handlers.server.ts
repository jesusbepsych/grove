import { authorizeDispatchSync } from "./dispatch-sync-auth.ts";
import { readDispatchSync } from "./dispatches.ts";
import { readBotLiveStatusWrite } from "./live-status.ts";

const NO_STORE = { "cache-control": "no-store" };

export async function handleBotStatusPost(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const denied = authorizeDispatchSync(request, rawBody);
  if (denied) return denied;
  let payload: unknown;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  try {
    const input = readBotLiveStatusWrite(payload);
    const { writeBotLiveStatus } = await import("./live-status-store.server.ts");
    const status = await writeBotLiveStatus(input);
    return Response.json({ ok: true, status }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save bot status.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function handleBotStatusGet(_request?: Request): Promise<Response> {
  try {
    const { listBotLiveStatuses } = await import("./live-status-store.server.ts");
    const result = await listBotLiveStatuses();
    return Response.json(
      { ok: true, serverTime: result.serverTime, statuses: result.statuses },
      { headers: NO_STORE },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load bot status.";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function handleDispatchSyncPost(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const denied = authorizeDispatchSync(request, rawBody);
  if (denied) return denied;
  let payload: unknown;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  try {
    const push = readDispatchSync(payload);
    const { applyIncomingDispatches } = await import("./dispatch-apply.server.ts");
    const result = await applyIncomingDispatches(push.dispatches);
    return Response.json({ ok: true, upsertedCount: result.upsertedCount }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}
