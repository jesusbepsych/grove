import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bearerMatches } from "./calendar-sync-auth.ts";
import { normalizeAllDayRange, readSyncPush } from "./calendar-sync.ts";

describe("calendar sync contract", () => {
  it("keeps an all-day civil range without shifting the date", () => {
    assert.deepEqual(normalizeAllDayRange("2026-12-21", "2026-12-22"), {
      startDate: "2026-12-21",
      endDate: "2026-12-22",
    });
    assert.deepEqual(normalizeAllDayRange("2026-12-21", "2026-12-21"), {
      startDate: "2026-12-21",
      endDate: "2026-12-22",
    });
  });

  it("reads a routine push and rejects a missing window", () => {
    const push = readSyncPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true }],
      events: [
        {
          googleEventId: "evt-1",
          calendarId: "primary",
          title: "Solstice",
          allDay: true,
          start: "2026-12-21",
          end: "2026-12-22",
        },
      ],
      ackMutations: [],
    });
    assert.equal(push.events[0]?.start, "2026-12-21");
    assert.equal(push.events[0]?.end, "2026-12-22");
    assert.throws(() => readSyncPush({ syncedAt: "now" }), /required/);
  });

  it("accepts only the matching bearer secret", () => {
    assert.equal(bearerMatches("Bearer grove-secret", "grove-secret"), true);
    assert.equal(bearerMatches("Bearer other-secret", "grove-secret"), false);
    assert.equal(bearerMatches(null, "grove-secret"), false);
  });
});

describe("calendar sync store", () => {
  it("upserts a window, keeps pending local edits, and acks a create", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { readFile } = await import("node:fs/promises");
    const pg = new PGlite();
    await pg.exec(await readFile(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
    await pg.exec(await readFile(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
    const sql = Object.assign(
      async () => {
        throw new Error("tagged SQL is unused in this test");
      },
      {
        query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
      },
    );
    const store = await import("./calendar-store.server.ts");
    store.setCalendarSqlForTests(sql as never);
    const syncedAt = "2026-12-21T15:00:00.000Z";
    const pushed = await store.applyRoutinePush({
      syncedAt,
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, selected: true }],
      events: [
        {
          googleEventId: "all-day-1",
          calendarId: "primary",
          title: "All day",
          allDay: true,
          start: "2026-12-21",
          end: "2026-12-22",
        },
      ],
      ackMutations: [],
    });
    assert.equal(pushed.syncedCount, 1);

    await store.claimCalendarOwner("user:test");
    const created = await store.queueLocalMutation("user:test", "create", {
      title: "Grove edit",
      calendarId: "primary",
      allDay: false,
      start: "2026-12-21T18:00:00.000Z",
      end: "2026-12-21T19:00:00.000Z",
    });

    const again = await store.applyRoutinePush({
      syncedAt: "2026-12-21T16:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true }],
      events: [
        {
          googleEventId: "all-day-1",
          calendarId: "primary",
          title: "All day renamed",
          allDay: true,
          start: "2026-12-21",
          end: "2026-12-22",
        },
      ],
      ackMutations: [],
    });
    assert.equal(again.pendingMutations.some((item) => item.id === created.mutationId), true);

    const snapshot = await store.readCalendarSnapshot("user:test", {
      timeMin: "2026-12-01T00:00:00.000Z",
      timeMax: "2027-01-01T00:00:00.000Z",
    });
    const allDay = snapshot.events.find((event) => event.title === "All day renamed");
    assert.equal(allDay?.start, "2026-12-21");
    assert.equal(allDay?.end, "2026-12-22");
    assert.equal(allDay?.allDay, true);
    const local = snapshot.events.find((event) => event.id === created.eventId);
    assert.equal(local?.title, "Grove edit");
    assert.equal(local?.pendingSync, true);

    await store.applyRoutinePush({
      syncedAt: "2026-12-21T17:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true }],
      events: [
        {
          googleEventId: "all-day-1",
          calendarId: "primary",
          title: "All day renamed",
          allDay: true,
          start: "2026-12-21",
          end: "2026-12-22",
        },
        {
          googleEventId: "google-created",
          calendarId: "primary",
          title: "Grove edit",
          allDay: false,
          start: "2026-12-21T18:00:00.000Z",
          end: "2026-12-21T19:00:00.000Z",
        },
      ],
      ackMutations: [{ id: created.mutationId, status: "applied", googleEventId: "google-created" }],
    });
    const acked = await store.readCalendarSnapshot("user:test");
    const other = await store.readCalendarSnapshot("user:other");
    assert.equal(other.events.length, 0);
    const linked = acked.events.find((event) => event.id === created.eventId);
    assert.equal(linked?.pendingSync, false);
    assert.equal(acked.pendingCount, 0);
    store.setCalendarSqlForTests(null);
    await pg.close();
  });
});
