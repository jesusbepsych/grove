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
    assert.equal(push.events[0]?.colorId, undefined);
    assert.throws(() => readSyncPush({ syncedAt: "now" }), /required/);
  });

  it("accepts a Google colorId and rejects values outside 1 through 11", () => {
    const push = readSyncPush({
      syncedAt: "2026-12-21T12:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true }],
      events: [
        {
          googleEventId: "evt-color",
          calendarId: "primary",
          title: "Painted",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
          colorId: "9",
        },
      ],
      ackMutations: [],
    });
    assert.equal(push.events[0]?.colorId, "9");
    assert.throws(
      () =>
        readSyncPush({
          syncedAt: "2026-12-21T12:00:00.000Z",
          windowStart: "2026-12-01T00:00:00.000Z",
          windowEnd: "2027-01-01T00:00:00.000Z",
          calendars: [],
          events: [
            {
              googleEventId: "evt-bad",
              calendarId: "primary",
              title: "Nope",
              allDay: true,
              start: "2026-12-21",
              colorId: "12",
            },
          ],
          ackMutations: [],
        }),
      /colorId/,
    );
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
    await pg.exec(await readFile(new URL("../../../migrations/0003_calendar_event_color.sql", import.meta.url), "utf8"));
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

  it("preserves Grove event colors across routine syncs that omit colorId", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [
        {
          googleEventId: "painted-1",
          calendarId: "primary",
          title: "Studio",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
          colorId: "9",
        },
        {
          googleEventId: "plain-1",
          calendarId: "primary",
          title: "Calendar default",
          allDay: false,
          start: "2026-12-21T17:00:00.000Z",
          end: "2026-12-21T18:00:00.000Z",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    let snapshot = await store.readCalendarSnapshot("user:test");
    const painted = snapshot.events.find((event) => event.title === "Studio");
    assert.equal(painted?.colorId, "9");
    assert.equal(painted?.color, "#5484ed");
    const plain = snapshot.events.find((event) => event.title === "Calendar default");
    assert.equal(plain?.colorId, undefined);
    assert.equal(plain?.color, "#0e7c72");

    await store.applyRoutinePush({
      syncedAt: "2026-12-21T16:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72" }],
      events: [
        {
          googleEventId: "painted-1",
          calendarId: "primary",
          title: "Studio renamed",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
        },
      ],
      ackMutations: [],
    });
    snapshot = await store.readCalendarSnapshot("user:test");
    const preserved = snapshot.events.find((event) => event.title === "Studio renamed");
    assert.equal(preserved?.colorId, "9");
    assert.equal(preserved?.color, "#5484ed");

    await store.applyRoutinePush({
      syncedAt: "2026-12-21T17:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72" }],
      events: [
        {
          googleEventId: "painted-1",
          calendarId: "primary",
          title: "Studio renamed",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
          colorId: "11",
        },
      ],
      ackMutations: [],
    });
    snapshot = await store.readCalendarSnapshot("user:test");
    const updated = snapshot.events.find((event) => event.title === "Studio renamed");
    assert.equal(updated?.colorId, "11");
    assert.equal(updated?.color, "#dc2127");
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("falls back to the default event color when neither colorId nor calendar color is set", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, selected: true }],
      events: [
        {
          googleEventId: "plain-2",
          calendarId: "primary",
          title: "No palette",
          allDay: true,
          start: "2026-12-21",
          end: "2026-12-22",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    const snapshot = await store.readCalendarSnapshot("user:test");
    const event = snapshot.events.find((item) => item.title === "No palette");
    assert.equal(event?.colorId, undefined);
    assert.equal(event?.color, "#039be5");
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("saves local colorId on create and update and queues it for Google write-back", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    const created = await store.queueLocalMutation("user:test", "create", {
      title: "Banana block",
      calendarId: "primary",
      allDay: false,
      start: "2026-12-21T18:00:00.000Z",
      end: "2026-12-21T19:00:00.000Z",
      colorId: "5",
    });
    let snapshot = await store.readCalendarSnapshot("user:test");
    const local = snapshot.events.find((event) => event.id === created.eventId);
    assert.equal(local?.colorId, "5");
    assert.equal(local?.color, "#fbd75b");
    let pull = await store.readRoutinePull();
    const createdMutation = pull.pendingMutations.find((item) => item.id === created.mutationId);
    assert.equal(createdMutation?.action, "create");
    assert.equal(createdMutation?.payload.colorId, "5");

    const updated = await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "Banana block",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-21T18:00:00.000Z",
        end: "2026-12-21T19:00:00.000Z",
        colorId: null,
      },
      created.eventId,
    );
    snapshot = await store.readCalendarSnapshot("user:test");
    const cleared = snapshot.events.find((event) => event.id === created.eventId);
    assert.equal(cleared?.colorId, undefined);
    assert.equal(cleared?.color, "#0e7c72");
    pull = await store.readRoutinePull();
    const updatedMutation = pull.pendingMutations.find((item) => item.id === updated.mutationId);
    assert.equal(updatedMutation?.action, "update");
    assert.equal(updatedMutation?.payload.colorId, null);
    store.setCalendarSqlForTests(null);
    await pg.close();
  });
});

async function openCalendarStore() {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFile } = await import("node:fs/promises");
  const pg = new PGlite();
  await pg.exec(await readFile(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
  await pg.exec(await readFile(new URL("../../../migrations/0003_calendar_event_color.sql", import.meta.url), "utf8"));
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
  return { store, pg };
}
