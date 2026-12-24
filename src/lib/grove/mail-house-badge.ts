import type { MailPersona } from "./mail.ts";

/** Counts above this render as `99+` on the house badge. */
export const HOUSE_UNREAD_BADGE_CAP = 99;

/**
 * Badge anchors sit just above each cottage roof/chimney, in the same
 * 0–100 neighborhood coordinates as `COTTAGES`.
 */
export const HOUSE_UNREAD_BADGE_ANCHOR: Record<MailPersona, { x: number; y: number }> = {
  everyday: { x: 13.7, y: 17.4 },
  scholar: { x: 50.4, y: 13.2 },
  studio: { x: 85.1, y: 18.0 },
};

/** Show the house badge only while that courier is indoors and the inbox has unread mail. */
export function houseUnreadBadgeVisible(inside: boolean, unreadCount: number): boolean {
  return inside && unreadCount > 0;
}

export function formatHouseUnreadBadge(unreadCount: number): string {
  const count = Math.max(0, Math.floor(unreadCount));
  if (count > HOUSE_UNREAD_BADGE_CAP) return "99+";
  return String(count);
}

export function houseUnreadBadgeLabel(unreadCount: number): string {
  const formatted = formatHouseUnreadBadge(unreadCount);
  const noun = unreadCount === 1 ? "unread letter" : "unread letters";
  return `${formatted} ${noun}`;
}
