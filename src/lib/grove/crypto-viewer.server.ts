import { requireIdentity } from "../../../cursor/identity.ts";
import { claimGroveOwner } from "./grove-owner.server.ts";

/** Signed-in person for Marketplace reads and watchlist edits. */
export async function requireCryptoViewer(request: Request): Promise<string> {
  const identity = await requireIdentity(request, { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}

/** Signed-in Grove owner for Marketplace reads and watchlist edits. */
export async function requireCryptoOwner(request: Request): Promise<string> {
  const userId = await requireCryptoViewer(request);
  return claimGroveOwner(userId);
}
