import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BLOCK_EDGE_GUTTER_PX,
  BOT_AVATAR_GAP_PX,
  BOT_AVATAR_PX,
  TWO_AVATAR_MIN_PX,
  blockFitsDayColumn,
  botAvatarLayout,
  botLineFitsTwoAvatars,
  botLineLabel,
  clusterLineCountForWidth,
  weekGridMetrics,
} from "./week-grid.ts";

describe("weekGridMetrics", () => {
  it("recomputes column and block widths from the live grid width", () => {
    const closed = weekGridMetrics(1232, 52);
    const open = weekGridMetrics(980, 52);
    assert.equal(closed.columnWidth, (1232 - 52) / 7);
    assert.equal(open.columnWidth, (980 - 52) / 7);
    assert.ok(open.columnWidth < closed.columnWidth);
    assert.equal(closed.blockWidth, closed.columnWidth - BLOCK_EDGE_GUTTER_PX * 2);
    assert.equal(open.blockWidth, open.columnWidth - BLOCK_EDGE_GUTTER_PX * 2);
    assert.equal(open.blockLeft, 2);
  });

  it("does not reuse a stale width after the rail narrows the grid", () => {
    const before = weekGridMetrics(1232, 52);
    const after = weekGridMetrics(980, 52);
    assert.notEqual(before.blockWidth, after.blockWidth);
    assert.equal(after.blockWidth + BLOCK_EDGE_GUTTER_PX * 2, after.columnWidth);
  });
});

describe("blockFitsDayColumn", () => {
  it("requires a 2px gutter on both sides of the day column", () => {
    const column = { left: 100, right: 200 };
    assert.equal(blockFitsDayColumn({ left: 102, right: 198 }, column), true);
    assert.equal(blockFitsDayColumn({ left: 101, right: 198 }, column), false);
    assert.equal(blockFitsDayColumn({ left: 102, right: 199 }, column), false);
    assert.equal(blockFitsDayColumn({ left: 90, right: 198 }, column), false);
  });
});

describe("botAvatarLayout", () => {
  it("renders avatars only for 1 to 3 runs", () => {
    assert.deepEqual(botAvatarLayout(1), { avatarCount: 1, overflowCount: 0 });
    assert.deepEqual(botAvatarLayout(2), { avatarCount: 2, overflowCount: 0 });
    assert.deepEqual(botAvatarLayout(3), { avatarCount: 3, overflowCount: 0 });
  });

  it("renders 3 avatars plus overflow runs - 3 when there are 4 or more runs", () => {
    assert.deepEqual(botAvatarLayout(4), { avatarCount: 3, overflowCount: 1 });
    assert.deepEqual(botAvatarLayout(5), { avatarCount: 3, overflowCount: 2 });
    assert.deepEqual(botAvatarLayout(6), { avatarCount: 3, overflowCount: 3 });
    assert.deepEqual(botAvatarLayout(3, 1), { avatarCount: 1, overflowCount: 2 });
  });
});

describe("botLineLabel", () => {
  it("names the bots and the run count for aria-label and tooltip", () => {
    assert.equal(botLineLabel(["Pip", "Otto"], 2), "2 bot runs: Pip, Otto");
    assert.equal(botLineLabel(["Mara"], 1), "1 bot run: Mara");
    assert.equal(botLineLabel(["Pip", "Otto", "Nia", "Lumen"], 4), "4 bot runs: Pip, Otto, Nia, Lumen");
  });
});

describe("bot line spacing", () => {
  it("keeps 16px avatars with 4px gaps and room for two avatars", () => {
    assert.equal(BOT_AVATAR_PX, 16);
    assert.equal(BOT_AVATAR_GAP_PX, 4);
    assert.equal(TWO_AVATAR_MIN_PX, 36);
    assert.equal(botLineFitsTwoAvatars(36), true);
    assert.equal(botLineFitsTwoAvatars(35), false);
  });

  it("recomputes cluster line counts from the live block width", () => {
    assert.equal(clusterLineCountForWidth(2, 120), 2);
    assert.equal(clusterLineCountForWidth(2, 80), 2);
  });
});

describe("week grid duration layout contract", () => {
  it("renders timed events as duration blocks instead of capped composite pills", () => {
    const board = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
    assert.match(board, /layoutWeekDay\(/);
    assert.match(board, /uniformHourHeights\(/);
    assert.match(board, /TimedEventBlock/);
    assert.match(board, /CompanionChip/);
    assert.doesNotMatch(board, /clusterBlockHeight\(0, contentHeight\)/);
    assert.doesNotMatch(board, /layoutWeekSources\(/);
  });
});
