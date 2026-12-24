import { requireIdentity } from "../../../cursor/identity.ts";
import { claimGroveOwner } from "./grove-owner.server.ts";

/** Signed-in person for Bot Dispatch Log reads and mark-read. */
export async function requireDispatchViewer(request: Request): Promise<string> {
  const identity = await requireIdentity(request, { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}

/** Signed-in Grove owner for Bot Dispatch Log reads and mark-read. */
export async function requireDispatchOwner(request: Request): Promise<string> {
  const userId = await requireDispatchViewer(request);
  return claimGroveOwner(userId);
}
