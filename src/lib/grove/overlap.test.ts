import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COLUMN_GUTTER_PX,
  MAX_OVERLAP_COLUMNS,
  MIN_COLUMN_PX,
  columnMetrics,
  columnsThatFit,
  isShortEvent,
  layoutDayEvents,
} from "./overlap.ts";

type Span = { id: string; start: number; end: number };

function span(id: string, start: number, end: number): Span {
  return { id, start, end };
}

function wideEnough(columns: number) {
  return columns * MIN_COLUMN_PX + Math.max(0, columns - 1) * COLUMN_GUTTER_PX;
}

describe("columnsThatFit", () => {
  it("caps at four columns and enforces 44px plus gutter", () => {
    assert.equal(columnsThatFit(wideEnough(1) - 1), 1);
    assert.equal(columnsThatFit(wideEnough(2)), 2);
    assert.equal(columnsThatFit(wideEnough(3)), 3);
    assert.equal(columnsThatFit(wideEnough(4)), 4);
    assert.equal(columnsThatFit(wideEnough(8)), MAX_OVERLAP_COLUMNS);
  });
});

describe("layoutDayEvents", () => {
  it("splits two overlapping events into equal halves", () => {
    const layout = layoutDayEvents([span("a", 60, 120), span("b", 90, 150)], wideEnough(4));
    assert.equal(layout.overflow.length, 0);
    assert.deepEqual(
      layout.placed.map((entry) => [entry.item.id, entry.col, entry.cols]),
      [
        ["a", 0, 2],
        ["b", 1, 2],
      ],
    );
  });

  it("splits three overlapping events into thirds", () => {
    const layout = layoutDayEvents(
      [span("a", 60, 120), span("b", 70, 130), span("c", 80, 140)],
      wideEnough(4),
    );
    assert.equal(layout.placed.length, 3);
    assert.ok(layout.placed.every((entry) => entry.cols === 3));
    assert.deepEqual(
      layout.placed.map((entry) => entry.col).sort(),
      [0, 1, 2],
    );
  });

  it("splits four overlapping events into quarters", () => {
    const layout = layoutDayEvents(
      [span("a", 60, 120), span("b", 65, 125), span("c", 70, 130), span("d", 75, 135)],
      wideEnough(4),
    );
    assert.equal(layout.overflow.length, 0);
    assert.ok(layout.placed.every((entry) => entry.cols === 4));
  });

  it("hides extra concurrent events behind overflow when more than four overlap", () => {
    const events = [0, 1, 2, 3, 4].map((index) => span(`e${index}`, 60, 120));
    const layout = layoutDayEvents(events, wideEnough(4));
    assert.equal(layout.placed.length, 3);
    assert.equal(layout.overflow.length, 1);
    assert.equal(layout.overflow[0]?.events.length, 2);
    assert.equal(layout.overflow[0]?.col, 3);
    assert.equal(layout.overflow[0]?.cols, 4);
    assert.ok(layout.placed.every((entry) => entry.cols === 4));
  });

  it("overflows sooner when the day column cannot fit 44px lanes", () => {
    const events = [span("a", 60, 120), span("b", 70, 130), span("c", 80, 140)];
    const layout = layoutDayEvents(events, wideEnough(2));
    assert.equal(layout.fitColumns, 2);
    assert.equal(layout.placed.length, 1);
    assert.equal(layout.overflow[0]?.events.length, 2);
    assert.equal(layout.placed[0]?.cols, 2);
  });

  it("keeps sequential events in the same column without extra lanes", () => {
    const layout = layoutDayEvents([span("a", 60, 120), span("b", 120, 180)], wideEnough(4));
    assert.equal(layout.overflow.length, 0);
    assert.deepEqual(
      layout.placed.map((entry) => [entry.item.id, entry.col, entry.cols]),
      [
        ["a", 0, 1],
        ["b", 0, 1],
      ],
    );
  });

  it("reuses a free column after an earlier event ends", () => {
    const layout = layoutDayEvents(
      [span("long", 60, 180), span("early", 60, 90), span("late", 90, 150)],
      wideEnough(4),
    );
    const byId = Object.fromEntries(layout.placed.map((entry) => [entry.item.id, entry]));
    assert.equal(byId.long?.cols, 2);
    assert.equal(byId.early?.col, 1);
    assert.equal(byId.late?.col, 1);
    assert.equal(layout.overflow.length, 0);
  });
});

describe("columnMetrics", () => {
  it("leaves a 2px gutter between equal columns", () => {
    const width = 100;
    const first = columnMetrics(0, 2, width);
    const second = columnMetrics(1, 2, width);
    const firstWidth = Number.parseFloat(first.width);
    const secondLeft = Number.parseFloat(second.left);
    assert.equal(secondLeft - firstWidth, COLUMN_GUTTER_PX);
  });
});

describe("isShortEvent", () => {
  it("treats events under 20 minutes as short", () => {
    assert.equal(isShortEvent(0, 19), true);
    assert.equal(isShortEvent(0, 20), false);
    assert.equal(isShortEvent(10, 40, 15), true);
  });

  it("treats zero-duration events as short so they keep an 18px block", () => {
    assert.equal(isShortEvent(13 * 60, 13 * 60, 0), true);
    assert.equal(isShortEvent(13 * 60, 13 * 60), true);
  });
});
