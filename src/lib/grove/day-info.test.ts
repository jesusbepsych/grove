import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DAY_INFO_SECTION_ORDER,
  DAY_INFO_SECTIONS,
  dayInfoRoutines,
  dayInfoSections,
  sortDayInfoEvents,
  sortDayInfoJots,
} from "./day-info.ts";
import type { Bot, GEvent, Jot, Routine } from "./types.ts";

function event(partial: Partial<GEvent> & Pick<GEvent, "id" | "title" | "start">): GEvent {
  return {
    end: partial.end ?? partial.start,
    allDay: false,
    ...partial,
  };
}

function jot(partial: Partial<Jot> & Pick<Jot, "id" | "title"> & { time?: string; minutes?: number }): Jot {
  return {
    date: "2026-12-21",
    repeat: "none",
    done: false,
    completedOn: [],
    ...partial,
  };
}

function routine(partial: Partial<Routine> & Pick<Routine, "id" | "title" | "time">): Routine {
  return {
    days: [1],
    enabled: true,
    paused: false,
    promptPreview: "",
    ...partial,
  };
}

function bot(id: string, name: string, routines: Routine[]): Bot {
  return {
    id,
    name,
    grokId: id,
    role: "research",
    personality: "precise",
    createdAt: "2026-01-01T00:00:00.000Z",
    interactions: 0,
    routines,
    reports: [],
    discontinued: false,
  };
}

describe("day info section contract", () => {
  it("always lists Calendar, then Jots, then Routines", () => {
    assert.deepEqual([...DAY_INFO_SECTION_ORDER], ["calendar", "jots", "routines"]);
    assert.deepEqual(
      dayInfoSections().map((section) => section.label),
      ["Calendar", "Jots", "Routines"],
    );
  });

  it("keeps sentence-case labels and persistent empty copy", () => {
    assert.equal(DAY_INFO_SECTIONS.calendar.label, "Calendar");
    assert.equal(DAY_INFO_SECTIONS.jots.label, "Jots");
    assert.equal(DAY_INFO_SECTIONS.routines.label, "Routines");
    assert.equal(DAY_INFO_SECTIONS.calendar.empty, "No events.");
    assert.equal(DAY_INFO_SECTIONS.jots.empty, "Nothing jotted.");
    assert.equal(DAY_INFO_SECTIONS.routines.empty, "No routines.");
    for (const section of dayInfoSections()) {
      assert.equal(section.label, section.label[0]!.toUpperCase() + section.label.slice(1).toLowerCase());
      assert.notEqual(section.label, section.label.toUpperCase());
    }
  });

  it("exposes stable heading ids for labelled groups", () => {
    assert.equal(DAY_INFO_SECTIONS.calendar.headingId, "day-info-calendar");
    assert.equal(DAY_INFO_SECTIONS.jots.headingId, "day-info-jots");
    assert.equal(DAY_INFO_SECTIONS.routines.headingId, "day-info-routines");
  });
});

describe("day info chronological sort", () => {
  it("pins all-day calendar events above timed events and sorts timed events by start", () => {
    const sorted = sortDayInfoEvents([
      event({ id: "late", title: "Late", start: "2026-12-21T16:00:00.000Z" }),
      event({ id: "all-day", title: "Farmers market", start: "2026-12-21", allDay: true }),
      event({ id: "early", title: "Early", start: "2026-12-21T09:00:00.000Z" }),
      event({ id: "all-day-2", title: "Library hold", start: "2026-12-21", allDay: true }),
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ["all-day", "all-day-2", "early", "late"],
    );
  });

  it("sorts timed jots by start time and keeps untimed jots first", () => {
    const sorted = sortDayInfoJots([
      jot({ id: "late", title: "Late jot", time: "15:00" }),
      jot({ id: "untimed", title: "Water the fern" }),
      jot({ id: "early", title: "Early jot", minutes: 8 * 60 }),
    ]);
    assert.deepEqual(
      sorted.map((item) => item.id),
      ["untimed", "early", "late"],
    );
  });

  it("sorts routines by start time regardless of bot order", () => {
    const monday = new Date("2026-12-21T12:00:00");
    const items = dayInfoRoutines(
      [
        bot("mara", "Mara", [routine({ id: "mara-draft", title: "Draft block", time: "09:30" })]),
        bot("pip", "Pip", [
          routine({ id: "pip-sweep", title: "Source sweep", time: "16:30" }),
          routine({ id: "pip-brief", title: "Morning brief", time: "08:00" }),
        ]),
        bot("otto", "Otto", [routine({ id: "otto-inbox", title: "Inbox triage", time: "08:15", paused: true })]),
      ],
      monday,
    );
    assert.deepEqual(
      items.map((item) => item.routine.id),
      ["pip-brief", "mara-draft", "pip-sweep"],
    );
  });
});

describe("day info panel markup contract", () => {
  const board = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

  it("renders Calendar, Jots, and Routines from the fixed section list", () => {
    assert.match(board, /const sections = dayInfoSections\(\)/);
    assert.match(board, /sections\.map\(\(section\) =>/);
    assert.match(board, /data-day-info-section=\{section\.id\}/);
    assert.doesNotMatch(board, /DetailBlock title="Routines"/);
    assert.doesNotMatch(board, /No bot routines/);
  });

  it("keeps persistent headers, muted empty lines, and right-aligned counts", () => {
    assert.match(board, /data-day-info-header=\{section\.id\}/);
    assert.match(board, /data-day-info-count=\{section\.id\}/);
    assert.match(board, /data-day-info-empty=\{section\.id\}/);
    assert.match(board, /\{section\.empty\}/);
    assert.match(css, /\.day-info-count \{[\s\S]*margin-left:\s*auto/);
    assert.match(css, /\.day-info-count \{[\s\S]*text-align:\s*right/);
    assert.match(css, /\.day-info-empty \{[\s\S]*opacity:\s*0\.55/);
  });

  it("uses sticky opaque headers and sentence-case heading styles", () => {
    assert.match(css, /\.day-info-header \{[\s\S]*position:\s*sticky/);
    assert.match(css, /\.day-info-header \{[\s\S]*top:\s*0/);
    assert.match(css, /\.day-info-header \{[\s\S]*background-color:\s*var\(--color-paper\)/);
    assert.match(css, /\.day-info-heading \{[\s\S]*text-transform:\s*none/);
    assert.match(css, /\.day-info-heading \{[\s\S]*font-size:\s*12px/);
    assert.match(css, /\.day-info-heading \{[\s\S]*font-weight:\s*500/);
    assert.doesNotMatch(board, /day-info-heading[^"]*uppercase/);
  });

  it("labels each section group from its Calendar, Jots, or Routines heading", () => {
    assert.match(board, /role="group"/);
    assert.match(board, /aria-labelledby=\{section\.headingId\}/);
    assert.match(board, /id=\{section\.headingId\}/);
    assert.match(board, /\{section\.label\}/);
  });

  it("keeps a visible sticky Day and Month title on the Day information panel", () => {
    assert.match(board, /data-day-info-title="true"/);
    assert.match(board, /dayInfoTitle\(date\)/);
    assert.match(css, /\.day-info-title-bar \{[\s\S]*position:\s*sticky/);
    assert.match(css, /\.day-info-title-bar \{[\s\S]*flex-wrap:\s*wrap/);
    assert.match(css, /\.day-info-title \{[\s\S]*color:\s*var\(--color-ink\)/);
    assert.match(css, /\.day-info-title \{[\s\S]*font-family:\s*var\(--font-display\)/);
    assert.match(css, /\.day-info-title \{[\s\S]*min-width:\s*min\(100%,\s*8rem\)/);
    assert.match(css, /\.day-info-title \{[\s\S]*flex:\s*1 1 8rem/);
    assert.match(board, /day-info-hide/);
  });

  it("shows timed Day Detail events with the start–end range", () => {
    assert.match(board, /\{formatEventTime\(event\)\} · \{event\.title\}/);
    const model = readFileSync(new URL("./model.ts", import.meta.url), "utf8");
    assert.match(model, /\$\{format\(start, "h:mm a"\)\} – \$\{format\(end, "h:mm a"\)\}/);
  });

  it("keeps the Day Detail jot row clamp and tooltip", () => {
    const jotsUi = readFileSync(new URL("../../components/grove/day-info-jots.tsx", import.meta.url), "utf8");
    assert.match(jotsUi, /data-jot-row="true"/);
    assert.match(jotsUi, /jot-row-title/);
    assert.match(jotsUi, /title=\{jot\.title\}/);
    assert.match(css, /\.jot-row-title \{[\s\S]*overflow:\s*hidden/);
    assert.match(css, /\.jot-row-title \{[\s\S]*text-overflow:\s*ellipsis/);
    assert.match(css, /\.jot-row-title \{[\s\S]*white-space:\s*nowrap/);
    assert.doesNotMatch(jotsUi, />\s*Remove\s*</);
    assert.doesNotMatch(board, />\s*Remove\s*</);
  });
});
