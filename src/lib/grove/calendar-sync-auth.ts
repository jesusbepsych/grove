import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Constant-time bearer check. Hash first so unequal lengths do not leak. */
export function bearerMatches(header: string | null, secret: string): boolean {
  if (!secret || !header) return false;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  if (!match?.[1]) return false;
  const given = createHash("sha256").update(match[1]).digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(given, expected);
}

export function syncSecret(): string {
  return process.env.GROVE_SYNC_SECRET?.trim() ?? "";
}

const SIGNATURE_MAX_AGE_SEC = 5 * 60;

/** Stripe-style `t=<unix>,v1=<hmac>` over `${timestamp}.${rawBody}`. */
export function groveSignatureMatches(
  header: string | null,
  secret: string,
  rawBody: string,
  nowMs = Date.now(),
): boolean {
  if (!secret || !header) return false;
  const match = /^t=(\d+),v1=([0-9a-f]+)$/i.exec(header.trim());
  if (!match?.[1] || !match[2]) return false;
  const timestamp = Number(match[1]);
  if (!Number.isFinite(timestamp)) return false;
  const age = Math.abs(Math.floor(nowMs / 1000) - timestamp);
  if (age > SIGNATURE_MAX_AGE_SEC) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const given = Buffer.from(match[2].toLowerCase(), "utf8");
  const want = Buffer.from(expected, "utf8");
  if (given.length !== want.length) return false;
  return timingSafeEqual(given, want);
}
