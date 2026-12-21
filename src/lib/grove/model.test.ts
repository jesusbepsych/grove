import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatEventTime, formatMinutesRange } from "./model.ts";
import type { GEvent } from "./types.ts";

function timed(start: Date, end: Date, title = "Behavioral Work: R.B"): GEvent {
  return {
    id: "behavioral",
    title,
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: false,
  };
}

describe("formatEventTime", () => {
  it("shows the full start–end range for timed events", () => {
    const start = new Date(2026, 11, 21, 9, 30);
    const end = new Date(2026, 11, 21, 13, 30);
    assert.equal(formatEventTime(timed(start, end)), "9:30 AM – 1:30 PM");
  });

  it("keeps all-day events labeled All day", () => {
    assert.equal(
      formatEventTime({
        id: "market",
        title: "Farmers market",
        start: "2026-12-21",
        end: "2026-12-22",
        allDay: true,
      }),
      "All day",
    );
  });
});

describe("formatMinutesRange", () => {
  it("formats week-grid minutes as a 12-hour range", () => {
    assert.equal(formatMinutesRange(9 * 60 + 30, 13 * 60 + 30), "9:30 AM – 1:30 PM");
  });
});
