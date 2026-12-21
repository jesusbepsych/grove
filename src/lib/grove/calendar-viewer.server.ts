import { getRequest } from "@tanstack/react-start/server";
import { requireIdentity } from "../../../cursor/identity.ts";

/** Signed-in person for calendar reads and edits. Preview viewers stay off production rows. */
export async function requireCalendarViewer(): Promise<string> {
  const identity = await requireIdentity(getRequest(), { onFailure: "throw" });
  if (identity.kind !== "person") {
    throw new Error("Unauthorized");
  }
  return identity.stage === "preview" ? `preview:${identity.sub}` : identity.sub;
}
