export const ROSTER_CARD_WIDTH = 96;
export const ROSTER_CARD_GAP = 12;
export const ROSTER_CARD_SLOT = ROSTER_CARD_WIDTH + ROSTER_CARD_GAP;
export const ROSTER_MIN_VISIBLE = 3;
export const ROSTER_MAX_VISIBLE = 6;
export const ROSTER_FADE_PX = 24;
export const ROSTER_PEEK_PX = 48;
export const ROSTER_CONNECT_WIDTH = 96;
export const ROSTER_DRAG_THRESHOLD_PX = 6;

export function visibleCapacity(availableWidth: number): number {
  const width = Number.isFinite(availableWidth) ? availableWidth : 0;
  return Math.min(ROSTER_MAX_VISIBLE, Math.max(ROSTER_MIN_VISIBLE, Math.floor(width / ROSTER_CARD_SLOT)));
}

export function rosterContentWidth(cardCount: number): number {
  if (cardCount <= 0) return 0;
  return cardCount * ROSTER_CARD_WIDTH + (cardCount - 1) * ROSTER_CARD_GAP;
}

export function rosterOverflows(cardCount: number, capacity: number, availableWidth?: number): boolean {
  if (cardCount > capacity) return true;
  if (availableWidth == null || !Number.isFinite(availableWidth)) return false;
  return rosterContentWidth(cardCount) > availableWidth + 0.5;
}

export function overflowViewportWidth(availableWidth: number, capacity: number): number {
  const width = Number.isFinite(availableWidth) ? Math.max(0, availableWidth) : 0;
  const full = rosterContentWidth(capacity);
  if (width <= full) return width;
  return Math.min(width, full + ROSTER_PEEK_PX);
}

export type FadeMaskState = {
  left: boolean;
  right: boolean;
};

export function fadeMaskState(
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
  epsilon = 1,
): FadeMaskState {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (maxScroll <= epsilon) return { left: false, right: false };
  return {
    left: scrollLeft > epsilon,
    right: scrollLeft < maxScroll - epsilon,
  };
}

export function fadeMaskAttribute(state: FadeMaskState): "none" | "left" | "right" | "both" {
  if (state.left && state.right) return "both";
  if (state.left) return "left";
  if (state.right) return "right";
  return "none";
}

export function stripAvailableWidth(rowWidth: number): number {
  const width = Number.isFinite(rowWidth) ? rowWidth : 0;
  return Math.max(0, width - ROSTER_CONNECT_WIDTH - ROSTER_CARD_GAP);
}

let sessionScrollLeft = 0;

export function readRosterScroll(): number {
  return sessionScrollLeft;
}

export function writeRosterScroll(scrollLeft: number): void {
  sessionScrollLeft = Number.isFinite(scrollLeft) ? Math.max(0, scrollLeft) : 0;
}

export function resetRosterScroll(): void {
  sessionScrollLeft = 0;
}
