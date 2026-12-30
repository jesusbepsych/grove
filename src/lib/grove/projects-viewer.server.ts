import { requireIdentity } from "../../../cursor/identity.ts";
import { claimGroveOwner } from "./grove-owner.server.ts";

/** Signed-in person for project tracker reads. */
export async function requireProjectViewer(request: Request): Promise<string> {
  const identity = await requireIdentity(request, { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}

/** Signed-in Grove owner for project tracker reads. */
export async function requireProjectOwner(request: Request): Promise<string> {
  const userId = await requireProjectViewer(request);
  return claimGroveOwner(userId);
}
