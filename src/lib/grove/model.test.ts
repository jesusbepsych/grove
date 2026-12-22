import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BUSYNESS_WEIGHT,
  dayBusynessScore,
  densityLevel,
  densityScore,
  eventBusynessKind,
  eventBusynessWeight,
  formatEventTime,
  formatMinutesRange,
  jotBusynessWeight,
  openCount,
  routineBusynessWeight,
} from "./model.ts";
import type { GEvent, Jot } from "./types.ts";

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

const DAY = new Date(2026, 11, 22, 12, 0, 0);

function event(title: string, extra: Partial<GEvent> = {}): GEvent {
  return {
    id: extra.id ?? title,
    title,
    start: extra.start ?? "2026-12-22T09:00:00",
    end: extra.end ?? "2026-12-22T10:00:00",
    allDay: extra.allDay ?? false,
    calendarId: extra.calendarId,
  };
}

function jot(partial: Partial<Jot> = {}): Jot {
  return {
    id: partial.id ?? "jot-1",
    title: partial.title ?? "File notes",
    date: partial.date ?? "2026-12-22",
    repeat: partial.repeat ?? "none",
    done: partial.done ?? false,
    completedOn: partial.completedOn ?? [],
  };
}

describe("busyness weights", () => {
  it("weighs an open jot at 3.0 and a completed jot at 0", () => {
    assert.equal(BUSYNESS_WEIGHT.jot, 3);
    assert.equal(jotBusynessWeight(jot(), DAY), 3);
    assert.equal(jotBusynessWeight(jot({ done: true }), DAY), 0);
    assert.equal(dayBusynessScore(DAY, [jot()], []), 3);
    assert.equal(dayBusynessScore(DAY, [jot({ done: true })], []), 0);
  });

  it("weighs Deadline, Appointment, and Work titles on the requested scale", () => {
    assert.equal(eventBusynessWeight(event("Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("Deadline: taxes")), 2.5);
    assert.equal(eventBusynessWeight(event("Tax Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("deadlines")), 2.5);
    assert.equal(eventBusynessWeight(event("Appointment")), 1.25);
    assert.equal(eventBusynessWeight(event("Dentist Appointment")), 1.25);
    assert.equal(eventBusynessWeight(event("appointments")), 1.25);
    assert.equal(eventBusynessWeight(event("Work")), 1);
    assert.equal(eventBusynessWeight(event("Behavioral Work: R.B")), 1);
    assert.equal(eventBusynessWeight(event("Clinic Work: morning")), 1);
    assert.equal(eventBusynessWeight(event("Work shift")), 1);
    assert.equal(dayBusynessScore(DAY, [], [event("Tax Deadline")]), 2.5);
    assert.equal(dayBusynessScore(DAY, [], [event("Dentist Appointment")]), 1.25);
    assert.equal(dayBusynessScore(DAY, [], [event("Clinic Work")]), 1);
  });

  it("uses Deadline over Appointment over Work and never double-counts", () => {
    assert.equal(eventBusynessKind(event("Work Deadline")), "deadline");
    assert.equal(eventBusynessWeight(event("Work Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("Appointment Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("Work Appointment")), 1.25);
    assert.equal(dayBusynessScore(DAY, [], [event("Work Deadline")]), 2.5);
  });

  it("ignores holidays, unmatched events, false-positive work words, and bot routines", () => {
    assert.equal(eventBusynessWeight(event("Public Holiday")), 0);
    assert.equal(
      eventBusynessWeight(
        event("Christmas Day", { calendarId: "en.usa#holiday@group.v.calendar.google.com" }),
      ),
      0,
    );
    assert.equal(
      eventBusynessWeight(event("Office closed", { calendarId: "team" }), [
        { id: "team", summary: "Holidays" },
      ]),
      0,
    );
    assert.equal(eventBusynessWeight(event("Holiday Work Party")), 0);
    assert.equal(eventBusynessWeight(event("Lunch with Nia")), 0);
    assert.equal(eventBusynessWeight(event("Workout")), 0);
    assert.equal(eventBusynessWeight(event("homework")), 0);
    assert.equal(eventBusynessWeight(event("network")), 0);
    assert.equal(eventBusynessWeight(event("Workshop")), 0);
    assert.equal(routineBusynessWeight(), 0);
    assert.equal(
      dayBusynessScore(DAY, [], [
        event("Public Holiday"),
        event("Workout"),
        event("Lunch with Nia"),
      ]),
      0,
    );
  });

  it("counts only weighed items in the open tally", () => {
    assert.equal(
      openCount(DAY, 1, [jot(), jot({ id: "done", done: true })], [
        event("Clinic Work"),
        event("Workout"),
        event("Public Holiday"),
      ]),
      2,
    );
  });
});

describe("density meter levels", () => {
  it("stays calm at 0 and treats one nearby Work event as light", () => {
    assert.equal(densityScore(DAY, [], []), 0);
    assert.equal(densityLevel(0), "calm");
    const work = densityScore(DAY, [], [event("Clinic Work")]);
    assert.equal(work, 4);
    assert.equal(densityLevel(work), "light");
  });

  it("ranks Appointment above Work and a Deadline or jot above both", () => {
    const work = densityScore(DAY, [], [event("Clinic Work")]);
    const appointment = densityScore(DAY, [], [event("Dentist Appointment")]);
    const deadline = densityScore(DAY, [], [event("Tax Deadline")]);
    const openJot = densityScore(DAY, [jot()], []);
    assert.ok(appointment > work);
    assert.equal(densityLevel(appointment), "light");
    assert.ok(deadline > appointment);
    assert.ok(openJot > deadline);
    assert.equal(densityLevel(deadline), "busy");
    assert.equal(densityLevel(openJot), "busy");
  });

  it("fills toward the top when jots, deadlines, and work stack up", () => {
    const stacked = densityScore(
      DAY,
      [jot({ id: "a" }), jot({ id: "b" }), jot({ id: "c" })],
      [event("Tax Deadline"), event("Clinic Work"), event("Dentist Appointment")],
    );
    assert.equal(densityLevel(stacked), "emergency");
  });
});
