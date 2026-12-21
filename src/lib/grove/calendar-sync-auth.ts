import { createHash, timingSafeEqual } from "node:crypto";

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
