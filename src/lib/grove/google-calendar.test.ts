import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addCalendarDays,
  eventOccursOnDay,
  filterEventsByCalendars,
  mapGoogleEvent,
  parseGoogleCalendars,
  parseGoogleEvents,
  resolveDisplayedEvents,
  resolveSelectedCalendarIds,
  timedEventLocal,
} from "./google-calendar.ts";
import { eventOnDay, sampleEvents } from "./model.ts";
import type { GEvent } from "./types.ts";

describe("all-day exclusive end dates", () => {
  it("keeps a one-day all-day event on its civil date without a timezone shift", () => {
    const event = mapGoogleEvent(
      {
        id: "hold",
        summary: "Library hold",
        start: { date: "2026-12-21" },
        end: { date: "2026-12-22" },
      },
      0,
    );
    assert.ok(event);
    assert.equal(event.allDay, true);
    assert.equal(event.start, "2026-12-21");
    assert.equal(event.end, "2026-12-22");
    assert.equal(eventOccursOnDay(event, "2026-12-20"), false);
    assert.equal(eventOccursOnDay(event, "2026-12-21"), true);
    assert.equal(eventOccursOnDay(event, "2026-12-22"), false);
    assert.equal(eventOnDay(event, "2026-12-21"), true);
  });

  it("covers every inclusive day of a multi-day all-day event", () => {
    const event = mapGoogleEvent(
      {
        id: "trip",
        summary: "Coast trip",
        start: { date: "2026-12-21" },
        end: { date: "2026-12-24" },
      },
      0,
    );
    assert.ok(event);
    assert.equal(event.start, "2026-12-21");
    assert.equal(event.end, "2026-12-24");
    assert.deepEqual(
      ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"].map((key) =>
        eventOccursOnDay(event, key),
      ),
      [false, true, true, true, false],
    );
  });

  it("treats a missing exclusive end as the next civil day", () => {
    const event = mapGoogleEvent(
      { id: "solo", summary: "Market", start: { date: "2026-01-01" } },
      0,
    );
    assert.equal(event?.end, "2026-01-02");
    assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
  });
});

describe("timed events", () => {
  it("keeps offset dateTimes and converts them to local date and minutes", () => {
    const event = mapGoogleEvent(
      {
        id: "sync",
        summary: "Team sync",
        start: { dateTime: "2026-12-21T15:30:00-05:00" },
        end: { dateTime: "2026-12-21T16:15:00-05:00" },
        location: "Studio",
        htmlLink: "https://calendar.google.com/event?eid=sync",
        colorId: "9",
      },
      0,
    );
    assert.ok(event);
    assert.equal(event.allDay, false);
    assert.equal(event.start, "2026-12-21T15:30:00-05:00");
    assert.equal(event.location, "Studio");
    assert.equal(event.link, "https://calendar.google.com/event?eid=sync");
    assert.equal(event.color, "#5484ed");
    assert.equal(event.colorId, "9");
    const local = timedEventLocal(event);
    assert.ok(local);
    const start = new Date("2026-12-21T15:30:00-05:00");
    assert.equal(local.date, `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`);
    assert.equal(local.startMinutes, start.getHours() * 60 + start.getMinutes());
    assert.equal(eventOccursOnDay(event, local.date), true);
  });
});

describe("cancelled events and calendars", () => {
  it("drops cancelled events and untitled rows", () => {
    const events = parseGoogleEvents({
      items: [
        { id: "gone", summary: "Cancelled standup", status: "cancelled", start: { dateTime: "2026-12-21T09:00:00Z" }, end: { dateTime: "2026-12-21T09:30:00Z" } },
        { id: "blank", summary: "", start: { date: "2026-12-21" }, end: { date: "2026-12-22" } },
        { id: "kept", summary: "Kept", status: "confirmed", start: { date: "2026-12-21" }, end: { date: "2026-12-22" } },
      ],
    });
    assert.equal(events.length, 1);
    assert.equal(events[0]?.title, "Kept");
  });

  it("parses calendar list rows and filters events by the chosen calendars", () => {
    const calendars = parseGoogleCalendars({
      calendars: [
        { id: "primary", summary: "Jesus", primary: true, backgroundColor: "#0E7C72", timeZone: "America/New_York", selected: true },
        { id: "work", summary: "Work", backgroundColor: "#5484ed", selected: false },
      ],
    });
    assert.equal(calendars[0]?.primary, true);
    assert.equal(calendars[0]?.color, "#0e7c72");
    assert.equal(calendars[0]?.timeZone, "America/New_York");
    assert.equal(calendars[1]?.selected, false);

    const events: GEvent[] = [
      { id: "a", title: "Home", start: "2026-12-21", end: "2026-12-22", allDay: true, calendarId: "primary" },
      { id: "b", title: "Standup", start: "2026-12-21T09:00:00Z", end: "2026-12-21T09:30:00Z", allDay: false, calendarId: "work" },
    ];
    assert.deepEqual(
      filterEventsByCalendars(events, ["primary"]).map((event) => event.id),
      ["a"],
    );
    assert.deepEqual(filterEventsByCalendars(events, []).map((event) => event.id), []);
    assert.deepEqual(
      resolveSelectedCalendarIds(calendars, null),
      ["primary"],
    );
    assert.deepEqual(resolveSelectedCalendarIds(calendars, ["work", "missing"]), ["work"]);
  });
});

describe("fallback behavior", () => {
  const now = new Date(2026, 11, 21, 12, 0, 0);
  const live: GEvent[] = [
    { id: "live-1", title: "Live standup", start: "2026-12-21T10:00:00", end: "2026-12-21T10:30:00", allDay: false },
  ];

  it("shows live Google events when the connector returned them", () => {
    const shown = resolveDisplayedEvents({
      mode: "live",
      remote: "google",
      remoteEvents: live,
      showSample: true,
      sample: sampleEvents(now),
    });
    assert.deepEqual(shown, live);
  });

  it("falls back to sample events when live sync is unavailable or demo mode is on", () => {
    const sample = sampleEvents(now);
    assert.equal(
      resolveDisplayedEvents({
        mode: "live",
        remote: "error",
        remoteEvents: [],
        showSample: true,
        sample,
      })[0]?.sample,
      true,
    );
    assert.equal(
      resolveDisplayedEvents({
        mode: "sample",
        remote: "google",
        remoteEvents: live,
        showSample: true,
        sample,
      })[0]?.sample,
      true,
    );
    assert.deepEqual(
      resolveDisplayedEvents({
        mode: "live",
        remote: "error",
        remoteEvents: [],
        showSample: false,
        sample,
      }),
      [],
    );
  });
});
