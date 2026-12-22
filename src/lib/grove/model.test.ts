import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BUSYNESS_WEIGHT,
  DENSITY_COPY,
  dayBusynessScore,
  densityBreakdown,
  densityLevel,
  densityScore,
  eventBusynessKind,
  eventBusynessWeight,
  formatDensityBreakdown,
  formatEventTime,
  formatMinutesRange,
  jotBusynessWeight,
  openCount,
  routineBusynessWeight,
} from "./model.ts";
import * as groveModel from "./model.ts";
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

function workShift(
  id: string,
  dayOffset: number,
  hours: number,
  startHour = 9,
): GEvent {
  const start = new Date(2026, 11, 22 + dayOffset, startHour, 0, 0);
  const end = new Date(start.getTime() + hours * 3_600_000);
  return {
    id,
    title: "Clinic Work",
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: false,
  };
}

function fiveHourWork(title = "Clinic Work"): GEvent {
  return event(title, { start: "2026-12-22T09:00:00", end: "2026-12-22T14:00:00" });
}

describe("busyness weights", () => {
  it("weighs an open jot at 3.0 and a completed jot at 0", () => {
    assert.equal(BUSYNESS_WEIGHT.jot, 3);
    assert.equal(jotBusynessWeight(jot(), DAY), 3);
    assert.equal(jotBusynessWeight(jot({ done: true }), DAY), 0);
    assert.equal(dayBusynessScore(DAY, [jot()], []), 3);
    assert.equal(dayBusynessScore(DAY, [jot({ done: true })], []), 0);
    assert.equal(densityScore(DAY, [jot()], []), 3);
  });

  it("weighs Deadline, Appointment, and Work titles on the requested scale", () => {
    assert.equal(eventBusynessWeight(event("Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("Deadline: taxes")), 2.5);
    assert.equal(eventBusynessWeight(event("Tax Deadline")), 2.5);
    assert.equal(eventBusynessWeight(event("deadlines")), 2.5);
    assert.equal(eventBusynessWeight(event("Appointment")), 1.25);
    assert.equal(eventBusynessWeight(event("Dentist Appointment")), 1.25);
    assert.equal(eventBusynessWeight(event("appointments")), 1.25);
    assert.equal(eventBusynessWeight(event("Work")), 0.2);
    assert.equal(eventBusynessWeight(fiveHourWork("Behavioral Work: R.B")), 1);
    assert.equal(eventBusynessWeight(fiveHourWork("Clinic Work: morning")), 1);
    assert.equal(eventBusynessWeight(fiveHourWork("Work shift")), 1);
    assert.equal(dayBusynessScore(DAY, [], [event("Tax Deadline")]), 2.5);
    assert.equal(dayBusynessScore(DAY, [], [event("Dentist Appointment")]), 1.25);
    assert.equal(dayBusynessScore(DAY, [], [event("Clinic Work")]), 0.2);
    assert.equal(dayBusynessScore(DAY, [], [fiveHourWork()]), 1);
  });

  it("defaults all-day or empty Work duration to 5 hours", () => {
    assert.equal(
      dayBusynessScore(DAY, [], [
        event("Clinic Work", { start: "2026-12-22", end: "2026-12-23", allDay: true }),
      ]),
      1,
    );
    assert.equal(
      dayBusynessScore(
        DAY,
        [],
        [event("Clinic Work", { start: "2026-12-22T09:00:00", end: "2026-12-22T09:00:00" })],
      ),
      1,
    );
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

  it("keeps a daily repeating jot from exploding the 7-day score", () => {
    const daily = jot({ repeat: "daily", date: "2026-12-01" });
    const score = densityScore(DAY, [daily], []);
    assert.equal(score, 2.5);
    assert.ok(score < 9);
    assert.equal(densityLevel(score), "light");
  });
});

describe("density meter levels", () => {
  it("stays calm at 0 and treats a short Work block as light", () => {
    assert.equal(densityScore(DAY, [], []), 0);
    assert.equal(densityLevel(0), "calm");
    const work = densityScore(DAY, [], [fiveHourWork()]);
    assert.equal(work, 1);
    assert.equal(densityLevel(work), "light");
    assert.equal(densityLevel(8.9), "light");
    assert.equal(densityLevel(9), "busy");
    assert.equal(densityLevel(17.9), "busy");
    assert.equal(densityLevel(18), "emergency");
  });

  it("scores 9 Work shifts totaling 24 hours as light, not emergency", () => {
    const shifts = [
      workShift("w1", 0, 3),
      workShift("w2", 0, 3, 13),
      workShift("w3", 1, 3),
      workShift("w4", 1, 3, 13),
      workShift("w5", 2, 3),
      workShift("w6", 2, 3, 13),
      workShift("w7", 3, 2),
      workShift("w8", 4, 2),
      workShift("w9", 5, 2),
    ];
    const score = densityScore(DAY, [], shifts);
    assert.equal(score, 4.8);
    assert.equal(densityLevel(score), "light");
  });

  it("scores 35 hours of Work as light", () => {
    const score = densityScore(DAY, [], [
      workShift("long", 0, 8),
      workShift("mid", 1, 8),
      workShift("late", 2, 8),
      workShift("end", 3, 8),
      workShift("fri", 4, 3),
    ]);
    assert.equal(score, 7);
    assert.equal(densityLevel(score), "light");
  });

  it("scores 25 hours of Work plus 2 open jots as busy", () => {
    const score = densityScore(
      DAY,
      [jot({ id: "a" }), jot({ id: "b", date: "2026-12-23" })],
      [workShift("a", 0, 8), workShift("b", 1, 8), workShift("c", 2, 9)],
    );
    assert.equal(score, 11);
    assert.equal(densityLevel(score), "busy");
  });

  it("scores 30 hours of Work, 3 open jots, and 2 deadlines as emergency", () => {
    const score = densityScore(
      DAY,
      [jot({ id: "a" }), jot({ id: "b", date: "2026-12-23" }), jot({ id: "c", date: "2026-12-24" })],
      [
        workShift("w1", 0, 8),
        workShift("w2", 1, 8),
        workShift("w3", 2, 8),
        workShift("w4", 3, 6),
        event("Tax Deadline", { id: "d1" }),
        event("Grant Deadline", { id: "d2", start: "2026-12-23T09:00:00", end: "2026-12-23T10:00:00" }),
      ],
    );
    assert.equal(score, 20);
    assert.equal(densityLevel(score), "emergency");
  });

  it("ignores weighed items outside the next 7 days", () => {
    const later = event("Tax Deadline", {
      start: "2026-12-30T09:00:00",
      end: "2026-12-30T10:00:00",
    });
    assert.equal(densityScore(DAY, [jot({ date: "2026-12-30" })], [later]), 0);
  });
});

describe("density breakdown", () => {
  it("formats clean 7-day category counts and work hours", () => {
    const workOnly = densityBreakdown(
      DAY,
      7,
      [],
      [
        workShift("w1", 0, 3),
        workShift("w2", 0, 3, 13),
        workShift("w3", 1, 3),
        workShift("w4", 1, 3, 13),
        workShift("w5", 2, 3),
        workShift("w6", 2, 3, 13),
        workShift("w7", 3, 2),
        workShift("w8", 4, 2),
        workShift("w9", 5, 2),
      ],
    );
    assert.deepEqual(workOnly, {
      jots: 0,
      deadlines: 0,
      appointments: 0,
      workCount: 9,
      workHours: 24,
    });
    assert.equal(formatDensityBreakdown(workOnly), "9 work (24h)");

    const mixed = densityBreakdown(
      DAY,
      7,
      [jot({ id: "a" }), jot({ id: "b", date: "2026-12-23" })],
      [
        event("Tax Deadline", { id: "deadline" }),
        event("Dentist Appointment", { id: "appt" }),
        workShift("w1", 0, 4),
        workShift("w2", 1, 4),
        workShift("w3", 2, 4),
        workShift("w4", 3, 4),
        workShift("w5", 4, 2),
        workShift("w6", 5, 2),
      ],
    );
    assert.equal(formatDensityBreakdown(mixed), "2 jots · 1 deadline · 1 appointment · 6 work (20h)");
    assert.equal(
      formatDensityBreakdown({ jots: 0, deadlines: 0, appointments: 0, workCount: 0, workHours: 0 }),
      "Nothing weighed ahead",
    );
  });

  it("keeps the meter card free of internal weighting copy", () => {
    assert.equal("DENSITY_LEGEND" in groveModel, false);
    assert.equal(/stacked/i.test(DENSITY_COPY.calm.hint), false);
    assert.equal(/stacked/i.test(DENSITY_COPY.light.hint), false);
    assert.equal(/weighs open jots/i.test(DENSITY_COPY.calm.hint), false);
    assert.equal(/Deadline, Appointment, and Work/i.test(DENSITY_COPY.light.hint), false);
  });
});
