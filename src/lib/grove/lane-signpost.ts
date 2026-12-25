import {
  changeTone,
  formatUsd,
  homePinnedCoins,
  type CoinQuote,
  type WatchlistCoin,
} from "./crypto.ts";

export const SIGNPOST_X_PERCENT = 62;
export const SIGNPOST_BASE_PERCENT = 16;
export const POST_WIDTH = 8;
export const POST_HEIGHT = 120;
export const POST_HEIGHT_COMPACT = 92;
export const POST_RADIUS_TOP = 3;
export const POST_FILL = "#b99b78";
export const POST_EDGE = "#a4865f";
/** Wide enough for 11px ticker, `$0.0436` / `$100.00` / `$49.4K`, and `▼12.34%` clear of the arrow. */
export const BOARD_WIDTH = 168;
export const BOARD_HEIGHT = 18;
export const BOARD_RADIUS = 2;
export const BOARD_STACK_GAP = 5;
export const BOARD_TOP_INSET = 8;
export const BOARD_FOOT_INSET = 8;
export const BOARD_OFFSET = 6;
export const BOARD_FONT = 11;
export const BOARD_GAP = 6;
export const BOARD_ROTATION = 0.6;
const BOARD_TILTS = [0.45, 0.6, 0.35, 0.55, 0.4] as const;
export const ARROW_POINT = 7;
export const SCENE_EDGE_INSET = 8;
export const LONG_PRESS_MS = 400;
export const LONG_PRESS_SLOP = 8;
export const UNDO_MS = 4000;
export const COLLAPSE_MS = 160;
export const LIVE_THROTTLE_MS = 30_000;
export const SCENE_COMPACT = 900;
export const SCENE_MOBILE = 640;
export const MENU_MAX_WIDTH = 180;
export const MENU_INSET = 8;
export const MENU_GAP = 6;
export const PRICE_CELL_CH = 8;
export const CHANGE_CELL_CH = 8;

export type SceneDensity = "full" | "compact" | "mobile";

export type SignpostCoinBoard = {
  kind: "coin";
  coin: WatchlistCoin;
  quote: CoinQuote | undefined;
  index: number;
};

export type SignpostBoard =
  | SignpostCoinBoard
  | { kind: "browse" }
  | { kind: "more" }
  | { kind: "overflow"; hidden: number }
  | { kind: "top"; coin: WatchlistCoin; quote: CoinQuote | undefined; index: number };

export type MenuBox = {
  left: number;
  top: number;
  width: number;
  height: number;
  placement: "above" | "below";
  arrowLeft: number;
};

export type LongPressSession = {
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  cancelled: boolean;
  fired: boolean;
};

export function sceneDensity(width: number): SceneDensity {
  if (width > 0 && width < SCENE_MOBILE) return "mobile";
  if (width > 0 && width < SCENE_COMPACT) return "compact";
  return "full";
}

export function boardRotation(index: number): number {
  return BOARD_TILTS[index % BOARD_TILTS.length] ?? BOARD_ROTATION;
}

export function rotatedBoardBox(
  width = BOARD_WIDTH,
  height = BOARD_HEIGHT,
  degrees = BOARD_ROTATION,
): { width: number; height: number } {
  const radians = (Math.abs(degrees) * Math.PI) / 180;
  return {
    width: width * Math.cos(radians) + height * Math.sin(radians),
    height: width * Math.sin(radians) + height * Math.cos(radians),
  };
}

export function boardSlotHeight(width = BOARD_WIDTH, degrees = BOARD_ROTATION): number {
  return Math.ceil(rotatedBoardBox(width, BOARD_HEIGHT, degrees).height);
}

export function boardPitch(width = BOARD_WIDTH): number {
  return boardSlotHeight(width) + BOARD_STACK_GAP;
}

export function postHeight(boardCount: number, width = BOARD_WIDTH): number {
  const count = Math.max(1, boardCount);
  const slots = Array.from({ length: count }, (_, index) => boardSlotHeight(width, boardRotation(index)));
  const stack = BOARD_TOP_INSET + slots.reduce((sum, slot) => sum + slot, 0) + (count - 1) * BOARD_STACK_GAP + BOARD_FOOT_INSET;
  return Math.ceil(Math.max(POST_HEIGHT_COMPACT, stack));
}

export function boardWidthForScene(sceneWidth: number): number {
  if (!(sceneWidth > 0)) return BOARD_WIDTH;
  const available = sceneWidth - SCENE_EDGE_INSET - BOARD_OFFSET - POST_WIDTH / 2;
  return Math.min(BOARD_WIDTH, Math.max(132, available));
}

export function signpostLeftPercent(sceneWidth: number, boardWidth: number): number {
  if (!(sceneWidth > 0)) return SIGNPOST_X_PERCENT;
  const needed = BOARD_OFFSET + boardWidth + SCENE_EDGE_INSET;
  const maxCenter = sceneWidth - needed;
  const preferred = (SIGNPOST_X_PERCENT / 100) * sceneWidth;
  const center = Math.min(preferred, Math.max(POST_WIDTH, maxCenter));
  return (center / sceneWidth) * 100;
}

export function quotesById(quotes: CoinQuote[]): Map<string, CoinQuote> {
  return new Map(quotes.map((quote) => [quote.id, quote]));
}

export function topMover(
  coins: WatchlistCoin[],
  quotes: Map<string, CoinQuote>,
): { coin: WatchlistCoin; quote: CoinQuote | undefined; index: number } | null {
  if (!coins.length) return null;
  let best = 0;
  let bestScore = -1;
  coins.forEach((coin, index) => {
    const change = quotes.get(coin.coinId)?.change24h;
    const score = change == null || !Number.isFinite(change) ? -1 : Math.abs(change);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  const coin = coins[best]!;
  return { coin, quote: quotes.get(coin.coinId), index: best };
}

export function signpostBoards(
  coins: WatchlistCoin[],
  quotes: CoinQuote[],
  density: SceneDensity,
): SignpostBoard[] {
  const pinned = homePinnedCoins(coins);
  const byId = quotesById(quotes);
  if (!pinned.length) return [{ kind: "browse" }];

  if (density === "mobile") {
    const mover = topMover(pinned, byId);
    if (!mover) return [{ kind: "browse" }];
    return [{ kind: "top", coin: mover.coin, quote: mover.quote, index: mover.index }];
  }

  const visibleLimit = density === "compact" ? 3 : pinned.length;
  const visible = pinned.slice(0, visibleLimit);
  const boards: SignpostBoard[] = visible.map((coin, index) => ({
    kind: "coin",
    coin,
    quote: byId.get(coin.coinId),
    index,
  }));

  if (density === "compact" && pinned.length > 3) {
    boards.push({ kind: "overflow", hidden: pinned.length - 3 });
    return boards;
  }

  if (pinned.length <= 2) boards.push({ kind: "more" });
  return boards;
}

export function formatBoardPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  return formatUsd(value);
}

export function formatBoardChange(value: number | null | undefined): string {
  const tone = changeTone(value);
  if (tone === "flat" || value == null || !Number.isFinite(value)) return "—";
  const glyph = tone === "up" ? "▲" : "▼";
  return `${glyph}${Math.abs(value).toFixed(2)}%`;
}

export function spokenPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "price unavailable";
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  const [wholeRaw, fractionRaw] = abs.toFixed(digits).split(".");
  const whole = Number(wholeRaw);
  const dollars = `${whole} ${whole === 1 ? "dollar" : "dollars"}`;
  if (!fractionRaw || /^0+$/.test(fractionRaw)) return dollars;
  return `${dollars} ${fractionRaw}`;
}

export function spokenChange(value: number | null | undefined): string {
  const tone = changeTone(value);
  if (value == null || !Number.isFinite(value)) return "change unavailable";
  if (tone === "flat") return "unchanged";
  return `${tone} ${Math.abs(value).toFixed(2)} percent`;
}

export function coinBoardAriaLabel(
  symbol: string,
  price: number | null | undefined,
  change: number | null | undefined,
): string {
  return `${symbol}, ${spokenPrice(price)}, ${spokenChange(change)}, open in Marketplace`;
}

export function boardAriaLabel(board: SignpostBoard): string {
  if (board.kind === "browse") return "Browse the market, open in Marketplace";
  if (board.kind === "more") return "More pinned markets, open in Marketplace";
  if (board.kind === "overflow") return `${board.hidden} more pinned markets, open in Marketplace`;
  const symbol = board.coin.symbol;
  return coinBoardAriaLabel(symbol, board.quote?.price ?? null, board.quote?.change24h ?? null);
}

export function boardKey(board: SignpostBoard): string {
  if (board.kind === "coin" || board.kind === "top") return board.coin.coinId;
  return board.kind === "overflow" ? `overflow-${board.hidden}` : board.kind;
}

export function placeUnpinMenu(input: {
  board: { left: number; top: number; width: number; height: number };
  scene: { left: number; top: number; width: number; height: number };
  menu: { width: number; height: number };
}): MenuBox {
  const width = Math.min(MENU_MAX_WIDTH, Math.max(input.menu.width, 120));
  const height = input.menu.height;
  const sceneRight = input.scene.left + input.scene.width;
  const minLeft = input.scene.left + MENU_INSET;
  const maxLeft = sceneRight - MENU_INSET - width;
  let left = input.board.left;
  if (left < minLeft) left = minLeft;
  if (left > maxLeft) left = Math.max(minLeft, maxLeft);

  const aboveTop = input.board.top - MENU_GAP - height;
  const belowTop = input.board.top + input.board.height + MENU_GAP;
  const clipsTop = aboveTop < input.scene.top + MENU_INSET;
  const placement: "above" | "below" = clipsTop ? "below" : "above";
  let top = placement === "above" ? aboveTop : belowTop;
  const maxTop = input.scene.top + input.scene.height - MENU_INSET - height;
  if (top > maxTop) top = Math.max(input.scene.top + MENU_INSET, maxTop);
  if (top < input.scene.top + MENU_INSET) top = input.scene.top + MENU_INSET;

  const boardCenter = input.board.left + input.board.width / 2;
  const arrowLeft = Math.max(10, Math.min(width - 10, boardCenter - left));
  return { left, top, width, height, placement, arrowLeft };
}

export function startLongPress(pointerId: number, x: number, y: number, now: number): LongPressSession {
  return { pointerId, startX: x, startY: y, startedAt: now, cancelled: false, fired: false };
}

export function moveLongPress(session: LongPressSession, x: number, y: number): LongPressSession {
  if (session.cancelled || session.fired) return session;
  const dx = x - session.startX;
  const dy = y - session.startY;
  if (Math.hypot(dx, dy) > LONG_PRESS_SLOP) return { ...session, cancelled: true };
  return session;
}

export function fireLongPress(session: LongPressSession, now: number): LongPressSession {
  if (session.cancelled || session.fired) return session;
  if (now - session.startedAt < LONG_PRESS_MS) return session;
  return { ...session, fired: true };
}

export function endLongPress(session: LongPressSession | null): {
  openMenu: boolean;
  suppressClick: boolean;
  tap: boolean;
} {
  if (!session) return { openMenu: false, suppressClick: false, tap: false };
  if (session.fired) return { openMenu: true, suppressClick: true, tap: false };
  if (session.cancelled) return { openMenu: false, suppressClick: true, tap: false };
  return { openMenu: false, suppressClick: false, tap: true };
}

export function nextBoardFocusId(boardIds: string[], removedId: string): string | null {
  const index = boardIds.indexOf(removedId);
  if (index < 0) return boardIds[0] ?? null;
  return boardIds[index + 1] ?? boardIds[index - 1] ?? null;
}

export function liveAnnouncement(
  boards: SignpostBoard[],
  previous: Record<string, string>,
): { text: string; next: Record<string, string> } {
  const next: Record<string, string> = { ...previous };
  const parts: string[] = [];
  for (const board of boards) {
    if (board.kind !== "coin" && board.kind !== "top") continue;
    const stamp = `${board.quote?.price ?? "—"}:${board.quote?.change24h ?? "—"}`;
    const prior = previous[board.coin.coinId];
    next[board.coin.coinId] = stamp;
    if (prior && prior !== stamp) {
      parts.push(
        `${board.coin.symbol}, ${spokenPrice(board.quote?.price ?? null)}, ${spokenChange(board.quote?.change24h ?? null)}`,
      );
    }
  }
  return { text: parts.join(". "), next };
}
