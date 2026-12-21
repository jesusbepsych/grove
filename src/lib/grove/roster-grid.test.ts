import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ROSTER_DETAIL_STATS,
  filterRoster,
  rosterColumnCount,
  rosterGridPlacement,
  rosterRowsArePacked,
  sortRoster,
  timerBadgeText,
} from "./roster-grid.ts";
import type { Bot } from "./types.ts";

function bot(id: string, name: string, createdAt: string, time: string, days = [0, 1, 2, 3, 4, 5, 6]): Bot {
  return {
    id,
    name,
    grokId: id,
    role: "research",
    personality: "curious",
    createdAt,
    interactions: 1,
    routines: [
      {
        id: `${id}-run`,
        title: `${name} brief`,
        days,
        time,
        enabled: true,
        paused: false,
        promptPreview: "Keep it short.",
      },
    ],
    reports: [],
    discontinued: false,
  };
}

describe("rosterColumnCount", () => {
  it("uses 3 columns at 1400px and above, 2 from 1000 to 1399, and 1 below 1000", () => {
    assert.equal(rosterColumnCount(1536), 3);
    assert.equal(rosterColumnCount(1400), 3);
    assert.equal(rosterColumnCount(1399), 2);
    assert.equal(rosterColumnCount(1280), 2);
    assert.equal(rosterColumnCount(1000), 2);
    assert.equal(rosterColumnCount(999), 1);
  });
});

describe("rosterGridPlacement", () => {
  it("places cards in row-major order when nothing is expanded", () => {
    const placed = rosterGridPlacement(6, null, 3);
    assert.deepEqual(
      placed.map((cell) => [cell.index, cell.row, cell.column, cell.columnSpan]),
      [
        [0, 1, 1, 1],
        [1, 1, 2, 1],
        [2, 1, 3, 1],
        [3, 2, 1, 1],
        [4, 2, 2, 1],
        [5, 2, 3, 1],
      ],
    );
    assert.equal(rosterRowsArePacked(placed, 3), true);
  });

  it("expands the first card of a 3-column row into a full-width band beneath a packed row", () => {
    const placed = rosterGridPlacement(6, 0, 3);
    const byIndex = Object.fromEntries(placed.map((cell) => [cell.index, cell]));
    assert.deepEqual(
      [byIndex[1], byIndex[2], byIndex[3]].map((cell) => [cell.row, cell.column]),
      [
        [1, 1],
        [1, 2],
        [1, 3],
      ],
    );
    assert.equal(byIndex[0]?.row, 2);
    assert.equal(byIndex[0]?.column, 1);
    assert.equal(byIndex[0]?.columnSpan, 3);
    assert.equal(byIndex[0]?.expanded, true);
    assert.deepEqual(
      [byIndex[4], byIndex[5]].map((cell) => [cell.row, cell.column]),
      [
        [3, 1],
        [3, 2],
      ],
    );
    assert.equal(rosterRowsArePacked(placed, 3), true);
  });

  it("expands the last card of a 3-column row without leaving a hole or staircase", () => {
    const placed = rosterGridPlacement(6, 2, 3);
    const byIndex = Object.fromEntries(placed.map((cell) => [cell.index, cell]));
    assert.deepEqual(
      [byIndex[0], byIndex[1], byIndex[3]].map((cell) => [cell.row, cell.column]),
      [
        [1, 1],
        [1, 2],
        [1, 3],
      ],
    );
    assert.equal(byIndex[2]?.row, 2);
    assert.equal(byIndex[2]?.columnSpan, 3);
    assert.equal(rosterRowsArePacked(placed, 3), true);
  });

  it("expands the first and last cards of a 2-column row into a packed band", () => {
    const first = rosterGridPlacement(6, 0, 2);
    const firstBy = Object.fromEntries(first.map((cell) => [cell.index, cell]));
    assert.deepEqual(
      [firstBy[1], firstBy[2]].map((cell) => [cell.row, cell.column]),
      [
        [1, 1],
        [1, 2],
      ],
    );
    assert.equal(firstBy[0]?.row, 2);
    assert.equal(firstBy[0]?.columnSpan, 2);
    assert.equal(rosterRowsArePacked(first, 2), true);

    const last = rosterGridPlacement(6, 1, 2);
    const lastBy = Object.fromEntries(last.map((cell) => [cell.index, cell]));
    assert.deepEqual(
      [lastBy[0], lastBy[2]].map((cell) => [cell.row, cell.column]),
      [
        [1, 1],
        [1, 2],
      ],
    );
    assert.equal(lastBy[1]?.row, 2);
    assert.equal(lastBy[1]?.columnSpan, 2);
    assert.equal(rosterRowsArePacked(last, 2), true);
  });

  it("keeps a one-column expansion in place", () => {
    const placed = rosterGridPlacement(3, 1, 1);
    assert.deepEqual(
      placed.map((cell) => [cell.index, cell.row, cell.columnSpan, cell.expanded]),
      [
        [0, 1, 1, false],
        [1, 2, 1, true],
        [2, 3, 1, false],
      ],
    );
  });
});

describe("sortRoster and filterRoster", () => {
  const now = new Date("2026-12-21T12:00:00");
  const roster = [
    bot("pip", "Pip", "2026-12-10T08:00:00.000Z", "16:30"),
    bot("otto", "Otto", "2025-11-01T08:00:00.000Z", "08:15"),
    bot("mara", "Mara", "2026-08-01T08:00:00.000Z", "09:30"),
  ];

  it("sorts by name, stage, and next run", () => {
    assert.deepEqual(
      sortRoster(roster, "name", now).map((item) => item.id),
      ["mara", "otto", "pip"],
    );
    assert.deepEqual(
      sortRoster(roster, "stage", now).map((item) => item.id),
      ["otto", "mara", "pip"],
    );
    assert.deepEqual(
      sortRoster(roster, "next-run", now).map((item) => item.id),
      ["pip", "otto", "mara"],
    );
  });

  it("searches names, roles, and routine titles", () => {
    assert.deepEqual(
      filterRoster(roster, "pip").map((item) => item.id),
      ["pip"],
    );
    assert.deepEqual(
      filterRoster(roster, "brief").map((item) => item.id),
      ["pip", "otto", "mara"],
    );
    assert.equal(filterRoster(roster, "nobody").length, 0);
  });
});

describe("roster badges", () => {
  it("labels the timer with next in and keeps Bond off the Stage and Age row", () => {
    assert.deepEqual([...ROSTER_DETAIL_STATS], ["Stage", "Age"]);
    assert.equal(ROSTER_DETAIL_STATS.includes("Bond" as never), false);
    assert.equal(timerBadgeText("45m"), "next in 45m");
    assert.equal(timerBadgeText("Now"), "next in now");
  });
});
