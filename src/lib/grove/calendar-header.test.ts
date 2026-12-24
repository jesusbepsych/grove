import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calendarFilterCount,
  calendarHeaderTitle,
  calendarSyncStatusCopy,
  dayInfoTitle,
  shortRelativeSync,
  stepperShiftLabels,
  syncDotState,
} from "./calendar-header.ts";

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
    const header = readFileSync(new URL("../../components/grove/calendar-header.tsx", import.meta.url), "utf8");
    assert.match(header, /calendarHeaderTitle\(focus\)/);
    assert.match(board, /CalendarHeader/);
    assert.doesNotMatch(board, /Week of \$\{/);
    assert.match(board, /dayInfoTitle\(date\)/);
    assert.match(board, /data-day-info-title="true"/);
  });

  it("builds stepper labels, filter counts, and sync copy for the header", () => {
    assert.deepEqual(stepperShiftLabels("day"), { prev: "Previous day", next: "Next day" });
    assert.deepEqual(stepperShiftLabels("week"), { prev: "Previous week", next: "Next week" });
    assert.equal(calendarFilterCount({ bots: true, events: true, jots: true }), 0);
    assert.equal(calendarFilterCount({ bots: false, events: true, jots: false }), 2);
    const now = new Date("2026-12-24T12:00:00.000Z");
    assert.equal(shortRelativeSync("2026-12-24T10:00:00.000Z", now), "2h ago");
    assert.equal(syncDotState({ lastSyncedAt: "2026-12-24T11:58:00.000Z", now, offline: false }), "fresh");
    assert.equal(syncDotState({ lastSyncedAt: "2026-12-24T10:00:00.000Z", now, offline: false }), "recent");
    assert.equal(syncDotState({ lastSyncedAt: "2026-12-22T12:00:00.000Z", now, offline: false }), "stale");
    assert.equal(syncDotState({ lastSyncedAt: "2026-12-24T11:58:00.000Z", now, offline: true }), "offline");
    assert.equal(
      calendarSyncStatusCopy({
        calendarMode: "live",
        lastSyncedAt: "2026-12-24T10:00:00.000Z",
        remote: "google",
        now,
        syncing: false,
        notice: "",
      }),
      "Synced 2h ago",
    );
  });

  it("renders the two-line calendar header without a sync pill or bare chevrons", () => {
    const header = readFileSync(new URL("../../components/grove/calendar-header.tsx", import.meta.url), "utf8");
    const board = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(header, /header className="cal-header"/);
    assert.match(header, /role="group" aria-label="Date navigation"/);
    assert.match(header, /role="toolbar" aria-label="Calendar controls"/);
    assert.match(header, /role="radiogroup" aria-label="View"/);
    assert.match(header, /aria-controls="filter-panel"/);
    assert.match(header, /aria-label="Search events"/);
    assert.match(header, /aria-label="New event"/);
    assert.match(header, /aria-live="polite"/);
    assert.doesNotMatch(header, /CalendarSyncPill/);
    assert.doesNotMatch(board, /CalendarSyncPill/);
    assert.match(board, /id="filter-panel"/);
    assert.match(styles, /\.cal-stepper \{[\s\S]*width: 96px;[\s\S]*height: 28px;/);
    assert.match(styles, /\.cal-primary \{[\s\S]*background: #0f766e;/);
  });
});
