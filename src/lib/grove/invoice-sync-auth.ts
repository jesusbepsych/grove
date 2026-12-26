import { bearerMatches, groveSignatureMatches, syncSecret } from "./calendar-sync-auth.ts";
import { authorizeDispatchSync } from "./dispatch-sync-auth.ts";

function tokenMatches(request: Request, secret: string): boolean {
  if (bearerMatches(request.headers.get("authorization"), secret)) return true;
  const appToken = request.headers.get("x-cursor-app-token")?.trim() ?? "";
  return Boolean(appToken) && bearerMatches(`Bearer ${appToken}`, secret);
}

/**
 * Same secret and HMAC as Field Dispatch sync. Accepts the existing Bearer
 * header or `x-cursor-app-token`, and requires `x-grove-signature`.
 */
export function authorizeInvoiceSync(request: Request, rawBody: string): Response | null {
  const secret = syncSecret();
  if (!secret) {
    return Response.json({ ok: false, error: "Sync secret is not configured." }, { status: 503 });
  }
  if (!tokenMatches(request, secret)) {
    const denied = authorizeDispatchSync(request, rawBody);
    if (denied) return denied;
  }
  if (!groveSignatureMatches(request.headers.get("x-grove-signature"), secret, rawBody)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return null;
}
