import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASE_HOUR_PX,
  GRID_END_HOUR,
  GRID_START_HOUR,
  LINE_PX,
  MAX_CLUSTER_BLOCK_PX,
  MAX_HOUR_PX,
  MIN_FONT_PX,
  MIN_HOUR_PX,
  SINGLE_LINE_BLOCK_PX,
  blockHeightFor,
  clusterBlockHeight,
  clusterContentHeight,
  compositeContentHeight,
  fitCompositeLines,
  eventShowsLocation,
  eventShowsTime,
  eventTitleLineClamp,
  hourOffset,
  hourRowHeights,
  minutesToOffset,
  timedEventBlockHeight,
  titleLineBudget,
  totalHourHeight,
  uniformHourHeights,
} from "./hours.ts";

describe("hourRowHeights", () => {
  it("keeps every hour at least 40px and uses the base height when content fits", () => {
    const heights = hourRowHeights(6, 8, []);
    assert.equal(heights.length, 2);
    assert.ok(heights.every((height) => height >= MIN_HOUR_PX && height <= MAX_HOUR_PX));
    assert.deepEqual(heights, [BASE_HOUR_PX, BASE_HOUR_PX]);
  });

  it("grows an hour row to the tallest block in that row, up to the 56px cap", () => {
    const twoLine = clusterBlockHeight(40, clusterContentHeight(2));
    const heights = hourRowHeights(6, 10, [{ start: 8 * 60, end: 9 * 60, contentHeight: twoLine }]);
    assert.equal(twoLine, 44);
    assert.deepEqual(heights, [40, 40, 44, 40]);
  });

  it("caps a grown hour row at 56px", () => {
    const heights = hourRowHeights(6, 8, [{ start: 6 * 60, end: 7 * 60, contentHeight: 80 }]);
    assert.equal(heights[0], MAX_CLUSTER_BLOCK_PX);
    assert.equal(MAX_HOUR_PX, 56);
  });

  it("covers 6 AM through 10 PM as seventeen compact rows when blocks fit", () => {
    const heights = hourRowHeights(GRID_START_HOUR, GRID_END_HOUR, []);
    assert.equal(GRID_START_HOUR, 6);
    assert.equal(GRID_END_HOUR, 23);
    assert.equal(heights.length, 17);
    assert.ok(heights.every((height) => height === BASE_HOUR_PX));
    assert.equal(BASE_HOUR_PX, 40);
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

describe("clusterContentHeight", () => {
  it("sizes blocks with lines * 18 + 8 and a 26px minimum", () => {
    assert.equal(SINGLE_LINE_BLOCK_PX, 26);
    assert.equal(clusterContentHeight(1), 26);
    assert.equal(clusterContentHeight(2), 44);
    assert.equal(clusterContentHeight(2), Math.max(26, 2 * 18 + 8));
    assert.equal(clusterContentHeight(3), Math.max(26, 3 * 18 + 8));
  });
});

describe("clusterBlockHeight", () => {
  it("keeps a single-line bot block at 26px instead of stretching to the routine duration", () => {
    const durationPx = (50 / 60) * 40;
    assert.equal(clusterBlockHeight(durationPx, clusterContentHeight(1)), 26);
  });

  it("caps cluster blocks at 56px", () => {
    assert.equal(MAX_CLUSTER_BLOCK_PX, 56);
    assert.equal(clusterBlockHeight(40, 44), 44);
    assert.equal(clusterBlockHeight(40, 80), 56);
    assert.equal(clusterBlockHeight(70, 26), 26);
    assert.equal(clusterBlockHeight(30, Math.max(26, 2 * 18 + 8)), 44);
  });
});

describe("blockHeightFor", () => {
  it("sizes cluster blocks from content height", () => {
    assert.equal(blockHeightFor(40, 44), 44);
    assert.equal(blockHeightFor(50, 44), 44);
    assert.equal(blockHeightFor(12, 40, true), 18);
  });
});

describe("fitCompositeLines", () => {
  it("keeps two visible lines and hides the rest behind +N more", () => {
    const fitted = fitCompositeLines(4, 62);
    assert.equal(fitted.visibleCount, 2);
    assert.equal(fitted.hiddenCount, 2);
    assert.equal(fitted.wrapTitle, true);
  });

  it("lets a single title wrap when the block has room for two lines", () => {
    assert.equal(titleLineBudget(44), 2);
    assert.equal(fitCompositeLines(1, 44).wrapTitle, true);
    assert.equal(fitCompositeLines(1, 26).wrapTitle, false);
  });

  it("wraps the first composite title before ellipsis when a second line of room remains", () => {
    assert.equal(fitCompositeLines(2, 36).wrapTitle, false);
    assert.equal(fitCompositeLines(2, 62).wrapTitle, true);
  });
});

describe("uniformHourHeights", () => {
  it("keeps every week hour at the same 40px so multi-hour events span cleanly", () => {
    const heights = uniformHourHeights(GRID_START_HOUR, GRID_END_HOUR);
    assert.equal(heights.length, 17);
    assert.ok(heights.every((height) => height === BASE_HOUR_PX));
  });
});

describe("timedEventBlockHeight", () => {
  it("lets a 4-hour 9:30–13:30 event span four hour rows instead of a 26–56px pill", () => {
    const heights = uniformHourHeights(GRID_START_HOUR, GRID_END_HOUR);
    const start = 9 * 60 + 30;
    const end = 13 * 60 + 30;
    const height = timedEventBlockHeight(start, end, GRID_START_HOUR, heights);
    const fourHours = 4 * BASE_HOUR_PX;
    assert.equal(height, fourHours);
    assert.ok(height > MAX_CLUSTER_BLOCK_PX);
    assert.equal(minutesToOffset(start, GRID_START_HOUR, heights), 3.5 * BASE_HOUR_PX);
    assert.equal(minutesToOffset(end, GRID_START_HOUR, heights), 7.5 * BASE_HOUR_PX);
  });

  it("still keeps a short event at the single-line minimum", () => {
    const heights = uniformHourHeights(GRID_START_HOUR, GRID_END_HOUR);
    assert.equal(timedEventBlockHeight(9 * 60, 9 * 60 + 10, GRID_START_HOUR, heights), SINGLE_LINE_BLOCK_PX);
  });
});

describe("event block content budget", () => {
  it("shows the time range from 42px and location from 72px", () => {
    assert.equal(eventShowsTime(41), false);
    assert.equal(eventShowsTime(42), true);
    assert.equal(eventShowsLocation(71), false);
    assert.equal(eventShowsLocation(72), true);
    assert.equal(eventTitleLineClamp(26), 1);
    assert.equal(eventTitleLineClamp(42), 2);
    assert.equal(eventTitleLineClamp(72), 3);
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
