import { authorizeInvoiceSync } from "./invoice-sync-auth.ts";
import { isInvoiceStatus, readInvoiceSync } from "./invoices.ts";

const NO_STORE = { "cache-control": "no-store" };

export async function handleInvoiceSyncPost(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const denied = authorizeInvoiceSync(request, rawBody);
  if (denied) return denied;
  let payload: unknown;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  try {
    const { listJobProfiles, applyIncomingInvoices } = await import("./invoice-store.server.ts");
    const profiles = await listJobProfiles();
    const invoices = readInvoiceSync(payload, profiles);
    const result = await applyIncomingInvoices(invoices);
    return Response.json(
      { ok: true, upsertedCount: result.upsertedCount, createdIds: result.createdIds },
      { headers: NO_STORE },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}

async function ownerOr401(request: Request): Promise<string | Response> {
  try {
    const { requireInvoiceOwner } = await import("./invoice-viewer.server.ts");
    return await requireInvoiceOwner(request);
  } catch {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
}

export async function handleInvoiceListGet(request: Request): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  try {
    const url = new URL(request.url);
    const month = url.searchParams.get("month")?.trim() || undefined;
    const year = url.searchParams.get("year")?.trim() || undefined;
    const { listInvoices, monthLedger, yearLedger, listJobProfiles, homeLedgerSnapshot } = await import(
      "./invoice-store.server.ts"
    );
    if (url.searchParams.get("home") === "1") {
      const stamp = month || new Date().toISOString().slice(0, 7);
      return Response.json({ ok: true, ...(await homeLedgerSnapshot(userId, stamp)) }, { headers: NO_STORE });
    }
    const profiles = await listJobProfiles();
    if (month) {
      return Response.json({ ok: true, profiles, ledger: await monthLedger(userId, month) }, { headers: NO_STORE });
    }
    const invoices = await listInvoices(userId);
    const yearStrip = year ? await yearLedger(userId, year) : [];
    return Response.json({ ok: true, profiles, invoices, yearStrip }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load invoices.";
    const status = message === "Unauthorized" ? 401 : 500;
    return Response.json({ ok: false, error: message }, { status });
  }
}

export async function handleInvoiceGet(request: Request, id: string): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  try {
    const { readInvoice } = await import("./invoice-store.server.ts");
    return Response.json({ ok: true, invoice: await readInvoice(id, userId) }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load invoice.";
    const status = message === "Invoice not found." ? 404 : message === "Unauthorized" ? 401 : 500;
    return Response.json({ ok: false, error: message }, { status });
  }
}

export async function handleInvoicePatch(request: Request, id: string): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  const status = payload && typeof payload === "object" ? (payload as { status?: unknown }).status : undefined;
  if (!isInvoiceStatus(status)) {
    return Response.json({ ok: false, error: "status must be draft, reviewed, submitted, or paid." }, { status: 400 });
  }
  try {
    const { setInvoiceStatus } = await import("./invoice-store.server.ts");
    return Response.json({ ok: true, invoice: await setInvoiceStatus(id, status, userId) }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update invoice.";
    const code = message === "Invoice not found." ? 404 : message === "Unauthorized" ? 401 : 400;
    return Response.json({ ok: false, error: message }, { status: code });
  }
}

export async function handleInvoicePdfGet(request: Request, id: string): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  try {
    const { readInvoicePdf } = await import("./invoice-store.server.ts");
    const pdf = await readInvoicePdf(id, userId);
    const download = new URL(request.url).searchParams.get("download") === "1";
    return new Response(Buffer.from(pdf.bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `${download ? "attachment" : "inline"}; filename="${pdf.filename.replace(/"/g, "")}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load PDF.";
    const status = message === "Invoice not found." || message === "PDF not stored." ? 404 : message === "Unauthorized" ? 401 : 500;
    return Response.json({ ok: false, error: message }, { status });
  }
}

export async function handleJobProfilesPatch(request: Request): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Body must be JSON." }, { status: 400 });
  }
  const row = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const id = typeof row.id === "string" ? row.id.trim() : "";
  if (!id) return Response.json({ ok: false, error: "id is required." }, { status: 400 });
  try {
    const { updateJobProfile } = await import("./invoice-store.server.ts");
    const profile = await updateJobProfile(
      id,
      {
        rate: typeof row.rate === "number" ? row.rate : undefined,
        billingTo: typeof row.billingTo === "string" ? row.billingTo : undefined,
        name: typeof row.name === "string" ? row.name : undefined,
        color: typeof row.color === "string" ? row.color : undefined,
      },
      userId,
    );
    return Response.json({ ok: true, profile }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update job profile.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function handleDispatchInvoiceGet(request: Request): Promise<Response> {
  const userId = await ownerOr401(request);
  if (userId instanceof Response) return userId;
  const url = new URL(request.url);
  const id = url.searchParams.get("dispatchId")?.trim() || "";
  const routineName = url.searchParams.get("routineName");
  const runAt = url.searchParams.get("runAt") || "";
  if (!id && !routineName) return Response.json({ ok: false, error: "dispatchId is required." }, { status: 400 });
  try {
    const { findInvoiceForDispatch } = await import("./invoice-store.server.ts");
    const invoice = await findInvoiceForDispatch(userId, { id, routineName, runAt });
    return Response.json({ ok: true, invoice }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not match invoice.";
    return Response.json({ ok: false, error: message }, { status: message === "Unauthorized" ? 401 : 500 });
  }
}
