import { bearerMatches, groveSignatureMatches, syncSecret } from "./calendar-sync-auth.ts";

/** Bearer is required. When `x-grove-signature` is present it must also match. */
export function authorizeDispatchSync(request: Request, rawBody: string): Response | null {
  const secret = syncSecret();
  if (!secret) {
    return Response.json({ ok: false, error: "Sync secret is not configured." }, { status: 503 });
  }
  if (!bearerMatches(request.headers.get("authorization"), secret)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const signature = request.headers.get("x-grove-signature");
  if (signature && !groveSignatureMatches(signature, secret, rawBody)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  return null;
}
