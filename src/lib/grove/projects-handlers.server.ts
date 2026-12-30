import { authorizeInvoiceSync } from "./invoice-sync-auth.ts";
import { PROJECTS_WRITER_BOT_ID, readProjectSync, writerBotId } from "./projects.ts";

const NO_STORE = { "cache-control": "no-store" };

let ownerForTests: ((request: Request) => Promise<string>) | null = null;

/** Test hook so node tests can exercise owner reads without the Vite identity loader. */
export function setProjectOwnerForTests(owner: ((request: Request) => Promise<string>) | null): void {
  ownerForTests = owner;
}

export async function handleProjectSyncPost(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const denied = authorizeInvoiceSync(request, rawBody);
  if (denied) return denied;
  let payload: unknown;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json({ ok: false, error: "Body must be a JSON object." }, { status: 400 });
  }
  if (writerBotId(payload) !== PROJECTS_WRITER_BOT_ID) {
    return Response.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  try {
    const parsed = readProjectSync(payload);
    const { applyProjectSync } = await import("./projects-store.server.ts");
    const upserted = await applyProjectSync(parsed);
    return Response.json({ ok: true, upserted }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}

async function ownerOr401(request: Request): Promise<string | Response> {
  try {
    if (ownerForTests) return await ownerForTests(request);
    const { requireProjectOwner } = await import("./projects-viewer.server.ts");
    return await requireProjectOwner(request);
  } catch {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
}

export async function handleProjectsGet(request: Request): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  try {
    const { readProjectFeed } = await import("./projects-store.server.ts");
    const feed = await readProjectFeed();
    return Response.json(feed, {
      headers: {
        ...NO_STORE,
        etag: feed.revision,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load projects.";
    const status = message === "Unauthorized" ? 401 : 500;
    return Response.json({ ok: false, error: message }, { status });
  }
}

export async function handleNeedsYouPost(request: Request): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json({ ok: false, error: "Body must be a JSON object." }, { status: 400 });
  }
  const body = payload as Record<string, unknown>;
  const blockerId = typeof body.blockerId === "string" ? body.blockerId.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (!blockerId) return Response.json({ ok: false, error: "blockerId is required." }, { status: 400 });
  try {
    if (action === "dismiss") {
      const { dismissNeedsYou } = await import("./projects-store.server.ts");
      await dismissNeedsYou(blockerId);
      return Response.json({ ok: true }, { headers: NO_STORE });
    }
    if (action === "confirm" || action === "not_necessary") {
      const { respondNeedsYou } = await import("./projects-store.server.ts");
      const result = await respondNeedsYou({ blockerId, response: action, createdBy: userId });
      const { triggerBotActionsWebhook } = await import("./bot-actions-trigger.server.ts");
      const triggered = await triggerBotActionsWebhook();
      return Response.json({ ok: true, actionId: result.actionId, triggered }, { headers: NO_STORE });
    }
    return Response.json({ ok: false, error: "Unknown Needs you action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update that item.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}
