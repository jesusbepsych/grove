import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calendarSearchHasHits, searchCalendarItems } from "./calendar-search.ts";
import type { Bot, GEvent, Jot } from "./types.ts";

const now = new Date("2026-12-24T12:00:00.000Z");

const jots: Jot[] = [
  {
    id: "j1",
    title: "Water the plants",
    date: "2026-12-24",
    repeat: "none",
    done: false,
    completedOn: [],
  },
  {
    id: "j2",
    title: "Buy oat milk",
    date: "2026-12-25",
    repeat: "none",
    done: false,
    completedOn: [],
  },
];

const bots: Bot[] = [
  {
    id: "b1",
    name: "Mochi",
    grokId: "mochi",
    role: "ops",
    personality: "calm",
    createdAt: "2026-01-01T00:00:00.000Z",
    interactions: 0,
    discontinued: false,
    routines: [
      {
        id: "r1",
        title: "Morning stretch",
        days: [1, 2, 3, 4, 5],
        time: "08:00",
        enabled: true,
        paused: false,
        promptPreview: "Stretch",
      },
    ],
    reports: [],
  },
];

const events: GEvent[] = [
  {
    id: "e1",
    title: "Dentist",
    start: "2026-12-24T15:00:00.000Z",
    end: "2026-12-24T16:00:00.000Z",
    allDay: false,
  },
];

describe("searchCalendarItems", () => {
  it("returns no hits for a blank query", () => {
    const results = searchCalendarItems({
      query: "   ",
      now,
      jots,
      bots,
      events,
      showSampleRunning: false,
      botsSource: "live",
    });
    assert.equal(calendarSearchHasHits(results), false);
  });

  it("matches jots, routines, and events by title", () => {
    const jotHit = searchCalendarItems({
      query: "plants",
      now,
      jots,
      bots,
      events,
      showSampleRunning: false,
      botsSource: "live",
    });
    assert.equal(jotHit.jots[0]?.id, "j1");

    const routineHit = searchCalendarItems({
      query: "stretch",
      now,
      jots,
      bots,
      events,
      showSampleRunning: false,
      botsSource: "live",
    });
    assert.equal(routineHit.routines[0]?.routine.id, "r1");

    const eventHit = searchCalendarItems({
      query: "dent",
      now,
      jots,
      bots,
      events,
      showSampleRunning: false,
      botsSource: "live",
    });
    assert.equal(eventHit.events[0]?.id, "e1");
    assert.equal(calendarSearchHasHits(eventHit), true);
  });
});
