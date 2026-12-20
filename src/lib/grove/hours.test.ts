import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASE_HOUR_PX,
  MIN_FONT_PX,
  MIN_HOUR_PX,
  compositeContentHeight,
  hourOffset,
  hourRowHeights,
  minutesToOffset,
  totalHourHeight,
} from "./hours.ts";

describe("hourRowHeights", () => {
  it("keeps every hour at least 40px and uses the base height when content fits", () => {
    const heights = hourRowHeights(6, 8, []);
    assert.equal(heights.length, 2);
    assert.ok(heights.every((height) => height >= MIN_HOUR_PX));
    assert.deepEqual(heights, [BASE_HOUR_PX, BASE_HOUR_PX]);
  });

  it("grows the hours a tall composite occupies so the block is not clipped", () => {
    const contentHeight = compositeContentHeight(4, 1);
    const heights = hourRowHeights(6, 10, [{ start: 9 * 60, end: 10 * 60, contentHeight }]);
    assert.ok(contentHeight > BASE_HOUR_PX);
    assert.ok((heights[3] ?? 0) >= contentHeight - 0.5);
    assert.ok(heights.every((height) => height >= MIN_HOUR_PX));
    const top = minutesToOffset(9 * 60, 6, heights);
    const bottom = minutesToOffset(10 * 60, 6, heights);
    assert.ok(bottom - top >= contentHeight - 0.5);
  });

  it("never reports a row shorter than the 40px minimum", () => {
    const heights = hourRowHeights(6, 7, [], 20);
    assert.equal(heights[0], MIN_HOUR_PX);
  });
});

describe("minutesToOffset", () => {
  it("maps later hours from the grown row heights", () => {
    const heights = [40, 80, 40];
    assert.equal(minutesToOffset(6 * 60, 6, heights), 0);
    assert.equal(minutesToOffset(7 * 60, 6, heights), 40);
    assert.equal(minutesToOffset(7 * 60 + 30, 6, heights), 80);
    assert.equal(hourOffset(2, heights), 120);
    assert.equal(totalHourHeight(heights), 160);
  });
});

describe("MIN_FONT_PX", () => {
  it("keeps the calendar floor at 11px", () => {
    assert.equal(MIN_FONT_PX, 11);
  });
});
