import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DAY_CODES,
  DAY_PICKER_ORDER,
  DAY_PRESETS,
  daysMatchPreset,
  lastRoutineOccurrence,
  nextRoutineOccurrence,
  nextRunLabel,
  rosterNextStatus,
  routineIsOn,
  routineLastRunLabel,
  routineNextRunLabel,
} from "./model.ts";
import type { Bot, Routine } from "./types.ts";

const mondayMorning = new Date("2026-12-21T10:00:00");

function routine(partial: Partial<Routine> = {}): Routine {
  return {
    id: "pip-brief",
    title: "Morning brief",
    days: [1, 2, 3, 4, 5],
    time: "08:00",
    enabled: true,
    paused: false,
    promptPreview: "Scan overnight sources.",
    ...partial,
  };
}

function bot(routines: Routine[]): Bot {
  return {
    id: "pip",
    name: "Pip",
    grokId: "pip",
    role: "research",
    personality: "curious",
    createdAt: "2026-12-01T08:00:00.000Z",
    interactions: 1,
    routines,
    reports: [],
    discontinued: false,
  };
}

describe("day picker", () => {
  it("uses two-letter codes and Monday-first order so Saturday and Sunday stay distinct", () => {
    assert.deepEqual([...DAY_CODES], ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]);
    assert.deepEqual(
      DAY_PICKER_ORDER.map((day) => DAY_CODES[day]),
      ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
    );
  });

  it("matches Daily, Weekdays, and Weekends presets", () => {
    assert.equal(daysMatchPreset([...DAY_PRESETS.daily], "daily"), true);
    assert.equal(daysMatchPreset([...DAY_PRESETS.weekdays], "weekdays"), true);
    assert.equal(daysMatchPreset([...DAY_PRESETS.weekends], "weekends"), true);
    assert.equal(daysMatchPreset([1, 2, 3, 4, 5], "daily"), false);
    assert.equal(daysMatchPreset([0, 6], "weekdays"), false);
  });
});

describe("routine state model", () => {
  it("treats enabled and unpaused as the single on state", () => {
    assert.equal(routineIsOn(routine()), true);
    assert.equal(routineIsOn(routine({ enabled: false })), false);
    assert.equal(routineIsOn(routine({ paused: true })), false);
  });

  it("labels last and next run times and paused roster status", () => {
    const live = routine();
    assert.equal(routineLastRunLabel(live, mondayMorning), "Last: today 8:00 AM");
    assert.equal(routineNextRunLabel(live, mondayMorning), "Next: tomorrow 8:00 AM");
    assert.equal(routineNextRunLabel(routine({ enabled: false }), mondayMorning), "Next: Paused");
    assert.equal(rosterNextStatus(bot([live]), mondayMorning), "Next: tomorrow 8:00 AM");
    assert.equal(rosterNextStatus(bot([routine({ enabled: false })]), mondayMorning), "Paused");
    assert.equal(nextRoutineOccurrence(live, mondayMorning)?.getHours(), 8);
    assert.equal(lastRoutineOccurrence(live, mondayMorning)?.getDate(), 21);
  });

  it("labels a manually used bot with no visible routines as Manual instead of Paused", () => {
    const manual = bot([]);
    manual.live = true;
    manual.manualOnly = true;
    manual.manualRunCount = 3;
    manual.lastManualRunAt = mondayMorning.toISOString();
    assert.equal(rosterNextStatus(manual, mondayMorning), "Manual · Last used today");
    assert.equal(nextRunLabel(manual, mondayMorning), "Manual");
    const unused = bot([]);
    unused.live = true;
    unused.manualOnly = true;
    unused.manualRunCount = 0;
    assert.equal(nextRunLabel(unused, mondayMorning), "Manual");
    assert.equal(rosterNextStatus(unused, mondayMorning), "Manual · Active");
    const scheduled = routine({
      cron: "CRON_TZ=America/Los_Angeles 0 15 * * 3",
      timezone: "America/Los_Angeles",
      days: [3],
      time: "15:00",
    });
    assert.equal(rosterNextStatus(bot([scheduled]), mondayMorning).startsWith("Next:"), true);
    assert.notEqual(rosterNextStatus(bot([scheduled]), mondayMorning), "Paused");
  });
});
