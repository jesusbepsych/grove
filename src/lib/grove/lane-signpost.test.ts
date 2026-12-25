import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { CoinQuote, WatchlistCoin } from "./crypto.ts";
import {
  BOARD_HEIGHT,
  BOARD_STACK_GAP,
  BOARD_WIDTH,
  LONG_PRESS_MS,
  boardAriaLabel,
  boardPitch,
  boardRotation,
  boardWidthForScene,
  coinBoardAriaLabel,
  endLongPress,
  fireLongPress,
  formatBoardChange,
  formatBoardPrice,
  moveLongPress,
  nextBoardFocusId,
  placeUnpinMenu,
  postHeight,
  rotatedBoardBox,
  sceneDensity,
  signpostBoards,
  signpostLeftPercent,
  spokenPrice,
  startLongPress,
} from "./lane-signpost.ts";

function coin(id: string, symbol: string, pinnedHome = true): WatchlistCoin {
  return {
    coinId: id,
    symbol,
    name: symbol,
    iconUrl: "",
    sortOrder: 0,
    pinnedHome,
  };
}

function quote(id: string, price: number, change24h: number): CoinQuote {
  return {
    id,
    symbol: id.toUpperCase(),
    name: id,
    image: "",
    price,
    change1h: 0,
    change24h,
    change7d: 0,
    sparkline: [],
    marketCap: null,
    rank: null,
    lastUpdated: null,
  };
}

describe("lane signpost boards", () => {
  it("renders a browse board when nothing is pinned", () => {
    const boards = signpostBoards([], [], "full");
    assert.deepEqual(boards, [{ kind: "browse" }]);
    assert.equal(boardAriaLabel(boards[0]!), "Browse the market, open in Marketplace");
  });

  it("adds a More board for one or two pins", () => {
    const one = signpostBoards([coin("venice-token", "VVV")], [quote("venice-token", 33.24, 2.07)], "full");
    assert.equal(one.length, 2);
    assert.equal(one[0]?.kind, "coin");
    assert.equal(one[1]?.kind, "more");

    const two = signpostBoards(
      [coin("venice-token", "VVV"), coin("bitcoin", "BTC")],
      [quote("venice-token", 33.24, 2.07), quote("bitcoin", 61234.5, 4)],
      "full",
    );
    assert.equal(two.filter((board) => board.kind === "coin").length, 2);
    assert.equal(two.at(-1)?.kind, "more");
  });

  it("shows five pinned coins in pin order and never more", () => {
    const coins = ["a", "b", "c", "d", "e", "f"].map((id, index) => ({
      ...coin(id, id.toUpperCase()),
      sortOrder: index,
    }));
    const boards = signpostBoards(coins, [], "full");
    assert.equal(boards.length, 5);
    assert.deepEqual(
      boards.map((board) => (board.kind === "coin" ? board.coin.coinId : board.kind)),
      ["a", "b", "c", "d", "e"],
    );
  });

  it("tightens to three boards plus +N under 900px and a top mover under 640px", () => {
    const coins = [
      coin("venice-token", "VVV"),
      coin("bitcoin", "BTC"),
      coin("uniswap", "UNI"),
      coin("solana", "SOL"),
      coin("ripple", "XRP"),
    ];
    const quotes = [
      quote("venice-token", 33.24, 2.07),
      quote("bitcoin", 61234.5, 4),
      quote("uniswap", 8.1, -1),
      quote("solana", 140, 6.5),
      quote("ripple", 0.6, -0.4),
    ];
    assert.equal(sceneDensity(899), "compact");
    const compact = signpostBoards(coins, quotes, "compact");
    assert.equal(compact.length, 4);
    assert.equal(compact[3]?.kind, "overflow");
    if (compact[3]?.kind === "overflow") assert.equal(compact[3].hidden, 2);

    assert.equal(sceneDensity(639), "mobile");
    const mobile = signpostBoards(coins, quotes, "mobile");
    assert.equal(mobile.length, 1);
    assert.equal(mobile[0]?.kind, "top");
    if (mobile[0]?.kind === "top") assert.equal(mobile[0].coin.coinId, "solana");
  });

  it("keeps a missing quote on the board with an em dash price", () => {
    const boards = signpostBoards([coin("venice-token", "VVV")], [], "full");
    assert.equal(boards[0]?.kind, "coin");
    if (boards[0]?.kind === "coin") {
      assert.equal(formatBoardPrice(boards[0].quote?.price ?? null), "—");
    }
  });
});

describe("lane signpost labels and prices", () => {
  it("speaks price and direction in the board label", () => {
    assert.equal(spokenPrice(33.24), "33 dollars 24");
    assert.equal(
      coinBoardAriaLabel("VVV", 33.24, 2.07),
      "VVV, 33 dollars 24, up 2.07 percent, open in Marketplace",
    );
    assert.equal(
      coinBoardAriaLabel("UNI", 8.1, -1),
      "UNI, 8 dollars 10, down 1.00 percent, open in Marketplace",
    );
  });

  it("keeps board geometry fixed when a price crosses $100", () => {
    assert.equal(BOARD_WIDTH, 168);
    assert.equal(BOARD_HEIGHT, 18);
    assert.equal(formatBoardPrice(99.99), "$99.99");
    assert.equal(formatBoardPrice(100), "$100.00");
    assert.equal(formatBoardPrice(0.0436), "$0.0436");
    assert.equal(formatBoardPrice(49400), "$49.4K");
    assert.equal(formatBoardChange(-12.34), "▼12.34%");
    assert.equal(formatBoardPrice(99.99).length <= 8, true);
    assert.equal(formatBoardPrice(100).length <= 8, true);
    assert.equal(formatBoardPrice(0.0436).length <= 8, true);
    assert.equal(formatBoardChange(-12.34).length <= 8, true);
  });

  it("spaces boards by the rotated height plus a clear gap and sizes the post to the stack", () => {
    const box = rotatedBoardBox();
    assert.ok(box.height > BOARD_HEIGHT);
    assert.ok(boardPitch() >= box.height + BOARD_STACK_GAP);
    assert.ok(boardPitch() >= box.height + 4);
    const slots = [0, 1, 2, 3, 4].map((index) => Math.ceil(rotatedBoardBox(BOARD_WIDTH, BOARD_HEIGHT, boardRotation(index)).height));
    assert.ok(postHeight(5) >= 8 + slots.reduce((sum, slot) => sum + slot, 0) + 4 * BOARD_STACK_GAP);
    assert.ok(postHeight(4) >= 8 + slots.slice(0, 4).reduce((sum, slot) => sum + slot, 0) + 3 * BOARD_STACK_GAP);
    const phoneWidth = boardWidthForScene(334);
    assert.ok(phoneWidth >= 132);
    assert.ok(signpostLeftPercent(334, phoneWidth) < 62);
  });

  it("keeps every board on the same slight tilt", () => {
    for (let index = 0; index < 5; index += 1) {
      assert.ok(boardRotation(index) > 0);
      assert.ok(boardRotation(index) <= 0.6);
    }
  });
});

describe("lane signpost interaction", () => {
  it("fires a long-press at 400ms and suppresses the tap", () => {
    let session = startLongPress(1, 10, 10, 0);
    session = fireLongPress(session, LONG_PRESS_MS - 1);
    assert.equal(session.fired, false);
    session = fireLongPress(session, LONG_PRESS_MS);
    assert.equal(session.fired, true);
    assert.deepEqual(endLongPress(session), { openMenu: true, suppressClick: true, tap: false });
  });

  it("cancels a long-press after 8px of movement", () => {
    let session = startLongPress(1, 10, 10, 0);
    session = moveLongPress(session, 19, 10);
    assert.equal(session.cancelled, true);
    session = fireLongPress(session, LONG_PRESS_MS);
    assert.equal(session.fired, false);
    assert.equal(endLongPress(session).tap, false);
  });

  it("treats a short press as a tap", () => {
    const session = startLongPress(1, 4, 4, 0);
    assert.deepEqual(endLongPress(session), { openMenu: false, suppressClick: false, tap: true });
  });

  it("places the menu above the board and flips or clamps when it would clip", () => {
    const scene = { left: 100, top: 80, width: 640, height: 360 };
    const above = placeUnpinMenu({
      board: { left: 420, top: 220, width: 96, height: 18 },
      scene,
      menu: { width: 160, height: 72 },
    });
    assert.equal(above.placement, "above");
    assert.ok(above.top >= scene.top + 8);
    assert.ok(above.left >= scene.left + 8);
    assert.ok(above.left + above.width <= scene.left + scene.width - 8);

    const flipped = placeUnpinMenu({
      board: { left: 420, top: 88, width: 96, height: 18 },
      scene,
      menu: { width: 160, height: 72 },
    });
    assert.equal(flipped.placement, "below");

    const clamped = placeUnpinMenu({
      board: { left: 700, top: 220, width: 96, height: 18 },
      scene,
      menu: { width: 180, height: 72 },
    });
    assert.ok(clamped.left + clamped.width <= scene.left + scene.width - 8);
  });

  it("moves focus to the next board after an unpin", () => {
    assert.equal(nextBoardFocusId(["vvv", "btc", "uni"], "btc"), "uni");
    assert.equal(nextBoardFocusId(["vvv"], "vvv"), null);
  });
});

describe("lane signpost scene contract", () => {
  it("replaces the Home crypto card and leaves Marketplace, pins, and tab switching alone", () => {
    const home = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
    const stage = readFileSync(new URL("../../components/grove/mail-stage.tsx", import.meta.url), "utf8");
    const signpost = readFileSync(new URL("../../components/grove/lane-signpost.tsx", import.meta.url), "utf8");
    const marketplace = readFileSync(new URL("../../components/grove/marketplace.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    const root = readFileSync(new URL("../../routes/__root.tsx", import.meta.url), "utf8");
    const crypto = readFileSync(new URL("./crypto.ts", import.meta.url), "utf8");

    assert.doesNotMatch(home, /CryptoHomeCard/);
    assert.doesNotMatch(home, /crypto-home-card/);
    assert.match(stage, /<LaneSignpost/);
    assert.match(signpost, /aria-label="Pinned markets"/);
    assert.match(signpost, /aria-haspopup=\{coinBoard \? "menu"/);
    assert.match(signpost, /Unpinned \{undo\.coin\.symbol\}/);
    assert.match(signpost, /Browse the market/);
    assert.match(marketplace, /data-marketplace="true"/);
    assert.match(crypto, /HOME_PIN_LIMIT = 5/);
    assert.match(root, /installImmediateRouteCommit/);
    assert.match(styles, /\.lane-signpost \{[\s\S]*left: 62%/);
    assert.match(styles, /\.lane-signpost \{[\s\S]*bottom: 16%/);
    assert.match(styles, /\.lane-signpost \{[\s\S]*z-index: 2/);
    assert.match(styles, /\.lane-board-price \{[\s\S]*width: 8ch/);
    assert.match(styles, /\.lane-board-change \{[\s\S]*width: 8\.2ch/);
    assert.ok(boardPitch() >= rotatedBoardBox().height + 4);
  });
});
