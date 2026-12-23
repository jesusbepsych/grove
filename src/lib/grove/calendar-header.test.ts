import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calendarHeaderTitle, dayInfoTitle } from "./calendar-header.ts";

describe("calendar header titles", () => {
  it("always formats the viewed month and four-digit year", () => {
    assert.equal(calendarHeaderTitle(new Date(2026, 11, 21)), "December 2026");
    assert.equal(calendarHeaderTitle(new Date(2026, 11, 27)), "December 2026");
    assert.equal(calendarHeaderTitle(new Date(2027, 0, 3)), "January 2027");
  });

  it("formats the Day information panel title with weekday and month", () => {
    assert.equal(dayInfoTitle(new Date(2026, 11, 21)), "Monday, Dec 21");
    assert.equal(dayInfoTitle(new Date(2026, 11, 23)), "Wednesday, Dec 23");
  });

  it("uses the month-year helper for the overall calendar heading in every view", () => {
    const board = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
    assert.match(board, /calendarHeaderTitle\(focus\)/);
    assert.doesNotMatch(board, /Week of \$\{/);
    assert.match(board, /dayInfoTitle\(date\)/);
    assert.match(board, /data-day-info-title="true"/);
  });
});
