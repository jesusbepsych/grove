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
  TODAY_SUMMARY_LABEL,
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
    const board = readFileSync(
      new URL("../../components/grove/calendar-board.tsx", import.meta.url),
      "utf8",
    );
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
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
    assert.equal(
      syncDotState({ lastSyncedAt: "2026-12-24T11:58:00.000Z", now, offline: false }),
      "fresh",
    );
    assert.equal(
      syncDotState({ lastSyncedAt: "2026-12-24T10:00:00.000Z", now, offline: false }),
      "recent",
    );
    assert.equal(
      syncDotState({ lastSyncedAt: "2026-12-22T12:00:00.000Z", now, offline: false }),
      "stale",
    );
    assert.equal(
      syncDotState({ lastSyncedAt: "2026-12-24T11:58:00.000Z", now, offline: true }),
      "offline",
    );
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
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
    const search = readFileSync(
      new URL("../../components/grove/calendar-search.tsx", import.meta.url),
      "utf8",
    );
    const board = readFileSync(
      new URL("../../components/grove/calendar-board.tsx", import.meta.url),
      "utf8",
    );
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(header, /header className="cal-header"/);
    assert.match(header, /role="group" aria-label="Date navigation"/);
    assert.match(header, /role="toolbar" aria-label="Calendar controls"/);
    assert.match(header, /role="radiogroup" aria-label="View"/);
    assert.match(header, /aria-controls="filter-panel"/);
    assert.match(search, /aria-label="Search events"/);
    assert.match(header, /aria-label="New event"/);
    assert.match(header, /aria-live="polite"/);
    assert.doesNotMatch(header, /CalendarSyncPill/);
    assert.doesNotMatch(board, /CalendarSyncPill/);
    assert.match(board, /id="filter-panel"/);
    assert.match(styles, /\.cal-stepper \{[\s\S]*width: auto;[\s\S]*height: 28px;/);
    assert.match(styles, /\.cal-primary \{[\s\S]*background: #0f766e;/);
  });

  it("keeps prev and next period buttons in a standalone stepper beside the month title", () => {
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
    const stepper = header.slice(
      header.indexOf('className="cal-stepper"'),
      header.indexOf("const todaySummary"),
    );
    assert.match(header, /role="group" aria-label="Date navigation"/);
    assert.match(header, /className="cal-stepper-prev"/);
    assert.match(header, /className="cal-stepper-next"/);
    assert.match(header, /onClick=\{onPrev\}/);
    assert.match(header, /onClick=\{onNext\}/);
    assert.match(header, /aria-label=\{labels\.prev\}/);
    assert.match(header, /aria-label=\{labels\.next\}/);
    assert.doesNotMatch(stepper, /TODAY_SUMMARY_LABEL/);
    assert.doesNotMatch(stepper, /cal-today-summary/);
    assert.doesNotMatch(stepper, /onClick=\{onToday\}/);
  });

  it("labels the title-row control Today’s Summary as a standalone button that always opens today’s card", () => {
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
    const board = readFileSync(
      new URL("../../components/grove/calendar-board.tsx", import.meta.url),
      "utf8",
    );
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    const todayButton = header.slice(
      header.indexOf("const todaySummary"),
      header.indexOf("return ("),
    );
    assert.equal(TODAY_SUMMARY_LABEL, "Today’s Summary");
    assert.match(header, /TODAY_SUMMARY_LABEL/);
    assert.match(header, /className="cal-today-summary"/);
    assert.match(header, /onClick=\{onToday\}/);
    assert.doesNotMatch(header, /cal-stepper-today/);
    assert.doesNotMatch(todayButton, /cal-stepper-prev/);
    assert.doesNotMatch(todayButton, /cal-stepper-next/);
    assert.doesNotMatch(header, /aria-disabled=\{onTodayAlready\}/);
    assert.doesNotMatch(header, />\s*Today\s*</);
    assert.match(board, /setCursor\(today\)/);
    assert.match(board, /setSelected\(today\)/);
    assert.match(board, /setRailOpen\(true\)/);
    assert.match(board, /setSelected\(key\)/);
    assert.match(styles, /\.cal-today-summary \{[\s\S]*white-space:\s*nowrap;/);
    assert.match(styles, /\.cal-today-summary \{[\s\S]*padding:\s*0 12px;/);
    assert.match(styles, /\.cal-today-summary \{[\s\S]*border-radius:\s*14px;/);
    assert.doesNotMatch(styles, /\.cal-stepper-today/);
  });

  it("places Filters immediately after the Day Week Month switcher", () => {
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
    const toolbar = header.slice(
      header.indexOf('role="toolbar"'),
      header.indexOf("function ViewControl"),
    );
    const viewAt = toolbar.indexOf("<ViewControl");
    const filtersAt = toolbar.indexOf("cal-filters");
    const searchAt = toolbar.indexOf("<CalendarSearch");
    assert.ok(viewAt >= 0 && filtersAt > viewAt && searchAt > filtersAt);
    assert.match(header, /aria-expanded=\{filtersOpen\}/);
    assert.match(header, /aria-controls="filter-panel"/);
    assert.match(
      header,
      /filterCount > 0 \? <span className="cal-filter-badge">\{filterCount\}<\/span>/,
    );
    assert.doesNotMatch(toolbar, /className="divider"/);
  });

  it("keeps an inline search field with live results, clear, and slash focus", () => {
    const header = readFileSync(
      new URL("../../components/grove/calendar-header.tsx", import.meta.url),
      "utf8",
    );
    const search = readFileSync(
      new URL("../../components/grove/calendar-search.tsx", import.meta.url),
      "utf8",
    );
    const board = readFileSync(
      new URL("../../components/grove/calendar-board.tsx", import.meta.url),
      "utf8",
    );
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(header, /<CalendarSearch now=\{now\} inputRef=\{searchInputRef\} \/>/);
    assert.doesNotMatch(header, /onSearch/);
    assert.doesNotMatch(header, /cal-icon-btn/);
    assert.match(search, /className="cal-search-input"/);
    assert.match(search, /aria-label="Search events"/);
    assert.match(search, /aria-label="Clear search"/);
    assert.match(search, /event.key !== "Escape"/);
    assert.match(search, /searchCalendarItems/);
    assert.match(board, /searchInputRef.current\?\.focus\(\)/);
    assert.match(board, /event.key === "\/"/);
    assert.match(styles, /\.cal-search \{[\s\S]*height: 32px;/);
    assert.match(styles, /\.cal-header \.toolbar \{[\s\S]*flex-wrap:\s*wrap;/);
    assert.match(
      styles,
      /@media \(max-width: 1023px\) \{[\s\S]*\.grove-board\[data-rail="open"\] \{[\s\S]*grid-template-columns:\s*minmax\(0,\s*1fr\);/,
    );
  });
});
