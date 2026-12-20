import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASE_HOUR_PX,
  BLOCK_OVERFLOW_PX,
  LINE_PX,
  MAX_HOUR_PX,
  MIN_FONT_PX,
  MIN_HOUR_PX,
  blockHeightFor,
  compositeContentHeight,
  fitCompositeLines,
  hourOffset,
  hourRowHeights,
  minutesToOffset,
  titleLineBudget,
  totalHourHeight,
} from "./hours.ts";

describe("hourRowHeights", () => {
  it("keeps every hour at least 40px and uses the base height when content fits", () => {
    const heights = hourRowHeights(6, 8, []);
    assert.equal(heights.length, 2);
    assert.ok(heights.every((height) => height >= MIN_HOUR_PX && height <= MAX_HOUR_PX));
    assert.deepEqual(heights, [BASE_HOUR_PX, BASE_HOUR_PX]);
  });

  it("never grows an hour row past 56px even when a block wants more lines", () => {
    const contentHeight = compositeContentHeight(4, 2);
    const heights = hourRowHeights(6, 10, [{ start: 9 * 60, end: 10 * 60, contentHeight }]);
    assert.ok(contentHeight > MAX_HOUR_PX);
    assert.ok(heights.every((height) => height >= MIN_HOUR_PX && height <= MAX_HOUR_PX));
    assert.ok((heights[3] ?? 0) <= MAX_HOUR_PX);
  });

  it("grows toward content without exceeding the 56px cap", () => {
    const contentHeight = compositeContentHeight(2, 1);
    const heights = hourRowHeights(6, 10, [{ start: 9 * 60, end: 10 * 60, contentHeight }]);
    assert.ok((heights[3] ?? 0) >= Math.min(MAX_HOUR_PX, contentHeight - BLOCK_OVERFLOW_PX) - 0.5);
    assert.ok((heights[3] ?? 0) <= MAX_HOUR_PX);
  });

  it("never reports a row shorter than the 40px minimum", () => {
    const heights = hourRowHeights(6, 7, [], 20);
    assert.equal(heights[0], MIN_HOUR_PX);
  });
});

describe("compositeContentHeight", () => {
  it("uses 18px lines and 4px vertical padding", () => {
    assert.equal(LINE_PX, 18);
    assert.equal(compositeContentHeight(1, 0), 8 + 18);
    assert.equal(compositeContentHeight(2, 0), 8 + 36);
    assert.equal(compositeContentHeight(2, 1), 8 + 54);
  });
});

describe("blockHeightFor", () => {
  it("does not extend a block more than 8px past its duration", () => {
    assert.equal(blockHeightFor(40, 62), 48);
    assert.equal(blockHeightFor(50, 44), 50);
    assert.equal(blockHeightFor(12, 40, true), 18);
  });
});

describe("fitCompositeLines", () => {
  it("keeps two visible lines and hides the rest behind +N more", () => {
    const fitted = fitCompositeLines(4, 62);
    assert.equal(fitted.visibleCount, 2);
    assert.equal(fitted.hiddenCount, 2);
    assert.equal(fitted.wrapTitle, false);
  });

  it("lets a single title wrap when the block has room for two lines", () => {
    assert.equal(titleLineBudget(44), 2);
    assert.equal(fitCompositeLines(1, 44).wrapTitle, true);
    assert.equal(fitCompositeLines(1, 26).wrapTitle, false);
  });
});

describe("minutesToOffset", () => {
  it("maps later hours from the grown row heights", () => {
    const heights = [40, 56, 40];
    assert.equal(minutesToOffset(6 * 60, 6, heights), 0);
    assert.equal(minutesToOffset(7 * 60, 6, heights), 40);
    assert.equal(minutesToOffset(7 * 60 + 30, 6, heights), 68);
    assert.equal(hourOffset(2, heights), 96);
    assert.equal(totalHourHeight(heights), 136);
  });
});

describe("MIN_FONT_PX", () => {
  it("keeps the calendar floor at 11px", () => {
    assert.equal(MIN_FONT_PX, 11);
  });
});
