import { requireIdentity } from "../../../cursor/identity.ts";

/** Signed-in person for Mailroom reads and triage. */
export async function requireMailViewer(request: Request): Promise<string> {
  const identity = await requireIdentity(request, { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}
