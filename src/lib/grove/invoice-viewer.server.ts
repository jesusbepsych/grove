import { requireIdentity } from "../../../cursor/identity.ts";
import { claimGroveOwner } from "./grove-owner.server.ts";

/** Signed-in person for Counting House reads and status changes. */
export async function requireInvoiceViewer(request: Request): Promise<string> {
  const identity = await requireIdentity(request, { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}

/** Signed-in Grove owner for invoice reads, PDFs, and status changes. */
export async function requireInvoiceOwner(request: Request): Promise<string> {
  const userId = await requireInvoiceViewer(request);
  return claimGroveOwner(userId);
}
