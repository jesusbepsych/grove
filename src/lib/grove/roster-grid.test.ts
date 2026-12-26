import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ROSTER_SORT,
  ROSTER_DETAIL_STATS,
  ROSTER_SORT_STORAGE_KEY,
  compareRosterRuns,
  filterRoster,
  rosterColumnCount,
  rosterGridPlacement,
  rosterRoutineCount,
  rosterRowsArePacked,
  activityBadgeCount,
  readRosterSort,
  runsBadgeAriaLabel,
  runsBadgeText,
  sessionsBadgeAriaLabel,
  sessionsBadgeText,
  sortRoster,
  timerBadgeText,
  writeRosterSort,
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

  it("packs eight roster cards across 1, 2, and 3 columns without leftover holes", () => {
    for (const columns of [1, 2, 3] as const) {
      const placed = rosterGridPlacement(8, null, columns);
      assert.equal(placed.length, 8);
      assert.equal(rosterRowsArePacked(placed, columns), true);
      assert.equal(placed[7]?.row, Math.ceil(8 / columns));
    }
  });

  it("keeps an expanded card in its original cell without spanning or reordering neighbors", () => {
    const collapsed = rosterGridPlacement(6, null, 3);
    const expandedFirst = rosterGridPlacement(6, 0, 3);
    const expandedLast = rosterGridPlacement(6, 2, 3);

    assert.deepEqual(
      expandedFirst.map((cell) => [cell.index, cell.row, cell.column, cell.columnSpan]),
      collapsed.map((cell) => [cell.index, cell.row, cell.column, cell.columnSpan]),
    );
    assert.deepEqual(
      expandedLast.map((cell) => [cell.index, cell.row, cell.column, cell.columnSpan]),
      collapsed.map((cell) => [cell.index, cell.row, cell.column, cell.columnSpan]),
    );
    assert.equal(expandedFirst[0]?.expanded, true);
    assert.equal(expandedFirst[0]?.columnSpan, 1);
    assert.equal(expandedLast[2]?.expanded, true);
    assert.equal(expandedLast[2]?.columnSpan, 1);
    assert.equal(
      expandedFirst.every((cell) => cell.columnSpan === 1),
      true,
    );
    assert.equal(rosterRowsArePacked(expandedFirst, 3), true);
    assert.equal(rosterRowsArePacked(expandedLast, 3), true);
  });

  it("keeps a 2-column expansion in place for the first and last cards of a row", () => {
    const collapsed = rosterGridPlacement(6, null, 2);
    const first = rosterGridPlacement(6, 0, 2);
    const last = rosterGridPlacement(6, 1, 2);
    assert.deepEqual(
      first.map((cell) => [cell.row, cell.column, cell.columnSpan]),
      collapsed.map((cell) => [cell.row, cell.column, cell.columnSpan]),
    );
    assert.deepEqual(
      last.map((cell) => [cell.row, cell.column, cell.columnSpan]),
      collapsed.map((cell) => [cell.row, cell.column, cell.columnSpan]),
    );
    assert.equal(first[0]?.expanded, true);
    assert.equal(last[1]?.expanded, true);
    assert.equal(rosterRowsArePacked(first, 2), true);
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

  it("sorts by runs completed, most first, and breaks ties by name", () => {
    const counted = [
      Object.assign(bot("pip", "Pip", "2026-12-10T08:00:00.000Z", "16:30"), { routinesCompleted: 4, live: true }),
      Object.assign(bot("otto", "Otto", "2025-11-01T08:00:00.000Z", "08:15"), { routinesCompleted: 12, live: true }),
      Object.assign(bot("mara", "Mara", "2026-08-01T08:00:00.000Z", "09:30"), { routinesCompleted: 4, live: true }),
      Object.assign(bot("zero", "Zero", "2026-12-01T08:00:00.000Z", "10:00"), { routinesCompleted: 0, live: true }),
    ];
    assert.deepEqual(
      sortRoster(counted, "runs", now).map((item) => item.id),
      ["otto", "mara", "pip", "zero"],
    );
    assert.equal(compareRosterRuns(counted[1]!, counted[0]!) < 0, true);
    assert.equal(compareRosterRuns(counted[2]!, counted[0]!) < 0, true);
  });

  it("sorts sample badges by the same displayed run count", () => {
    const pip = bot("pip", "Pip", "2026-12-10T08:00:00.000Z", "16:30");
    const mara = bot("mara", "Mara", "2026-08-01T08:00:00.000Z", "09:30");
    const otto = bot("otto", "Otto", "2025-11-01T08:00:00.000Z", "08:15");
    pip.routinesCompleted = 90;
    mara.routinesCompleted = 1;
    otto.routinesCompleted = 2;
    assert.deepEqual(
      sortRoster([pip, mara, otto], "runs", now, true).map((item) => item.id),
      ["otto", "mara", "pip"],
    );
    assert.deepEqual(
      sortRoster([pip, mara, otto], "runs", now, false).map((item) => item.id),
      ["pip", "otto", "mara"],
    );
  });

  it("ranks manual-only bots by session count and keeps zero-run bots last", () => {
    const dash = bot("dash", "Dashboard PRODUCTION3", "2026-12-10T08:00:00.000Z", "16:30");
    dash.live = true;
    dash.routines = [];
    dash.manualOnly = true;
    dash.manualRunCount = 4;
    dash.routinesCompleted = 99;
    const invoices = Object.assign(bot("invoices", "Invoices", "2026-12-10T08:00:00.000Z", "09:00"), {
      live: true,
      routinesCompleted: 7,
    });
    const idle = Object.assign(bot("idle", "Idle", "2026-12-10T08:00:00.000Z", "11:00"), {
      live: true,
      routinesCompleted: 0,
    });
    const quietDash = bot("quiet", "Quiet Dashboard", "2026-12-10T08:00:00.000Z", "16:30");
    quietDash.live = true;
    quietDash.routines = [];
    quietDash.manualOnly = true;
    quietDash.manualRunCount = 0;
    quietDash.routinesCompleted = 8;
    assert.equal(activityBadgeCount(dash), 4);
    assert.equal(activityBadgeCount(quietDash), 0);
    assert.deepEqual(
      sortRoster([dash, invoices, idle, quietDash], "runs", now).map((item) => item.id),
      ["invoices", "dash", "idle", "quiet"],
    );
  });

  it("defaults roster sort to name and remembers a stored choice", () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
    };
    assert.equal(DEFAULT_ROSTER_SORT, "name");
    assert.equal(readRosterSort(storage), "name");
    writeRosterSort("runs", storage);
    assert.equal(memory.get(ROSTER_SORT_STORAGE_KEY), "runs");
    assert.equal(readRosterSort(storage), "runs");
    memory.set(ROSTER_SORT_STORAGE_KEY, "nope");
    assert.equal(readRosterSort(storage), "name");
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

describe("roster badges and stats", () => {
  it("labels the heart badge with N Runs / 1 Run and a runs-completed aria label", () => {
    assert.equal(runsBadgeText(4), "4 Runs");
    assert.equal(runsBadgeText(1), "1 Run");
    assert.equal(runsBadgeText(0), "0 Runs");
    assert.equal(runsBadgeAriaLabel(4), "4 runs completed");
    assert.equal(runsBadgeAriaLabel(1), "1 run completed");
    assert.equal(runsBadgeAriaLabel(0), "0 runs completed");
    assert.equal(sessionsBadgeText(4), "4 Sessions");
    assert.equal(sessionsBadgeText(1), "1 Session");
    assert.equal(sessionsBadgeText(0), "0 Sessions");
    assert.equal(sessionsBadgeAriaLabel(4), "4 manual sessions");
    assert.equal(sessionsBadgeAriaLabel(1), "1 manual session");
  });

  it("counts routine bots by runs and manual-only bots by sessions", () => {
    const pip = bot("pip", "Pip", "2026-12-10T08:00:00.000Z", "16:30");
    pip.live = true;
    pip.routinesCompleted = 0;
    pip.manualRunCount = 5;
    pip.manualOnly = false;
    assert.equal(activityBadgeCount(pip), 0);
    const dash = bot("dash", "Dashboard PRODUCTION3", "2026-12-10T08:00:00.000Z", "16:30");
    dash.live = true;
    dash.routines = [];
    dash.manualOnly = true;
    dash.manualRunCount = 4;
    dash.routinesCompleted = 4;
    assert.equal(activityBadgeCount(dash), 4);
  });

  it("keeps Stage, Age, and Routines on the stat row and Bond off it", () => {
    assert.deepEqual([...ROSTER_DETAIL_STATS], ["Stage", "Age", "Routines"]);
    assert.equal(ROSTER_DETAIL_STATS.includes("Bond" as never), false);
    assert.equal(timerBadgeText("45m"), "next in 45m");
    assert.equal(timerBadgeText("Now"), "next in now");
    assert.equal(timerBadgeText("Manual"), "Manual");
  });

  it("counts configured routines separately from completed runs", () => {
    const pip = bot("pip", "Pip", "2026-12-10T08:00:00.000Z", "16:30");
    pip.routinesCompleted = 12;
    pip.routines.push({
      id: "pip-sweep",
      title: "Source sweep",
      days: [1, 3, 5],
      time: "16:30",
      enabled: true,
      paused: false,
      promptPreview: "Collect sources.",
    });
    assert.equal(rosterRoutineCount(pip), 2);
    assert.equal(pip.routinesCompleted, 12);
    assert.notEqual(rosterRoutineCount(pip), pip.routinesCompleted);
  });
});
