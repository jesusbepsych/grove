export const RAIL_OPEN_MIN_WIDTH = 1400;

export function defaultRailOpen(width: number): boolean {
  return Number.isFinite(width) && width >= RAIL_OPEN_MIN_WIDTH;
}
