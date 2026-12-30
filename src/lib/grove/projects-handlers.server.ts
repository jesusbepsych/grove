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
