import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bearerMatches } from "./calendar-sync-auth.ts";
import { normalizeAllDayRange, readSyncPush, requireMutationTimes } from "./calendar-sync.ts";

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

  it("requires trimmed start and end times before a mutation is queued", () => {
    assert.deepEqual(requireMutationTimes(false, " 2026-12-21T18:00:00.000Z ", "2026-12-21T19:00:00.000Z"), {
      start: "2026-12-21T18:00:00.000Z",
      end: "2026-12-21T19:00:00.000Z",
    });
    assert.deepEqual(requireMutationTimes(true, "2026-12-21", "2026-12-22"), {
      start: "2026-12-21",
      end: "2026-12-22",
    });
    assert.throws(() => requireMutationTimes(false, "", "2026-12-21T19:00:00.000Z"), /required/);
    assert.throws(() => requireMutationTimes(false, "2026-12-21T18:00:00.000Z", "   "), /required/);
    assert.throws(() => requireMutationTimes(true, "2026-12-21", ""), /required/);
    assert.throws(() => requireMutationTimes(false, "not-a-time", "2026-12-21T19:00:00.000Z"), /timestamps/);
    assert.throws(() => requireMutationTimes(true, "2026-12-21T00:00:00.000Z", "2026-12-22"), /YYYY-MM-DD/);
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

  it("propagates a title color to matching events and queues Google updates", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [
        {
          googleEventId: "standup-1",
          calendarId: "primary",
          title: "Standup",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T15:30:00.000Z",
        },
        {
          googleEventId: "standup-2",
          calendarId: "primary",
          title: "  standup ",
          allDay: false,
          start: "2026-12-22T15:00:00.000Z",
          end: "2026-12-22T15:30:00.000Z",
        },
        {
          googleEventId: "other-1",
          calendarId: "primary",
          title: "Retro",
          allDay: false,
          start: "2026-12-21T17:00:00.000Z",
          end: "2026-12-21T18:00:00.000Z",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    let snapshot = await store.readCalendarSnapshot("user:test");
    const source = snapshot.events.find((event) => event.title === "Standup");
    assert.ok(source);
    await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "Standup",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-21T15:00:00.000Z",
        end: "2026-12-21T15:30:00.000Z",
        colorId: "9",
      },
      source.id,
    );
    snapshot = await store.readCalendarSnapshot("user:test");
    const painted = snapshot.events.filter((event) => event.title.trim().toLowerCase() === "standup");
    assert.equal(painted.length, 2);
    assert.equal(painted.every((event) => event.colorId === "9"), true);
    assert.equal(snapshot.events.find((event) => event.title === "Retro")?.colorId, undefined);

    let pull = await store.readRoutinePull();
    const siblingUpdates = pull.pendingMutations.filter(
      (item) => item.action === "update" && item.googleEventId === "standup-2",
    );
    assert.equal(siblingUpdates.length, 1);
    assert.equal(siblingUpdates[0]?.payload.colorId, "9");
    assert.equal(
      pull.pendingMutations.some((item) => item.googleEventId === "other-1"),
      false,
    );

    await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "Standup",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-21T15:00:00.000Z",
        end: "2026-12-21T15:30:00.000Z",
        colorId: "5",
      },
      source.id,
    );
    pull = await store.readRoutinePull();
    const restyled = pull.pendingMutations.filter(
      (item) => item.action === "update" && item.googleEventId === "standup-2",
    );
    assert.equal(restyled.length, 1);
    assert.equal(restyled[0]?.payload.colorId, "5");
    snapshot = await store.readCalendarSnapshot("user:test");
    assert.equal(
      snapshot.events.filter((event) => event.title.trim().toLowerCase() === "standup").every((event) => event.colorId === "5"),
      true,
    );
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("propagates a newly created event color and clears matching titles together", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [
        {
          googleEventId: "review-1",
          calendarId: "primary",
          title: "Review",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    const created = await store.queueLocalMutation("user:test", "create", {
      title: " review ",
      calendarId: "primary",
      allDay: false,
      start: "2026-12-22T15:00:00.000Z",
      end: "2026-12-22T16:00:00.000Z",
      colorId: "7",
    });
    let snapshot = await store.readCalendarSnapshot("user:test");
    assert.equal(snapshot.events.find((event) => event.id === created.eventId)?.colorId, "7");
    assert.equal(snapshot.events.find((event) => event.title === "Review")?.colorId, "7");
    let pull = await store.readRoutinePull();
    assert.equal(
      pull.pendingMutations.some((item) => item.googleEventId === "review-1" && item.payload.colorId === "7"),
      true,
    );

    await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: " review ",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-22T15:00:00.000Z",
        end: "2026-12-22T16:00:00.000Z",
        colorId: null,
      },
      created.eventId,
    );
    snapshot = await store.readCalendarSnapshot("user:test");
    assert.equal(snapshot.events.every((event) => event.colorId === undefined), true);
    pull = await store.readRoutinePull();
    const clearedSibling = pull.pendingMutations.filter((item) => item.googleEventId === "review-1");
    assert.equal(clearedSibling.length, 1);
    assert.equal(clearedSibling[0]?.payload.colorId, null);
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("does not recolor other events when an edit leaves the color unchanged", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [
        {
          googleEventId: "focus-1",
          calendarId: "primary",
          title: "Focus",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
          colorId: "10",
        },
        {
          googleEventId: "focus-2",
          calendarId: "primary",
          title: "Focus",
          allDay: false,
          start: "2026-12-22T15:00:00.000Z",
          end: "2026-12-22T16:00:00.000Z",
          colorId: "3",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    const snapshot = await store.readCalendarSnapshot("user:test");
    const source = snapshot.events.find((event) => event.start === "2026-12-21T15:00:00.000Z");
    assert.ok(source);
    await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "Focus",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-21T15:30:00.000Z",
        end: "2026-12-21T16:30:00.000Z",
        description: "Keep the sibling color",
        colorId: "10",
      },
      source.id,
    );
    const after = await store.readCalendarSnapshot("user:test");
    assert.equal(after.events.find((event) => event.id === source.id)?.colorId, "10");
    assert.equal(after.events.find((event) => event.start === "2026-12-22T15:00:00.000Z")?.colorId, "3");
    const pull = await store.readRoutinePull();
    assert.equal(
      pull.pendingMutations.some((item) => item.googleEventId === "focus-2"),
      false,
    );
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("inherits an existing title color when a later sync omits colorId", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72", selected: true }],
      events: [
        {
          googleEventId: "yoga-1",
          calendarId: "primary",
          title: "Yoga",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
          colorId: "2",
        },
      ],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T16:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, color: "#0e7c72" }],
      events: [
        {
          googleEventId: "yoga-1",
          calendarId: "primary",
          title: "Yoga",
          allDay: false,
          start: "2026-12-21T15:00:00.000Z",
          end: "2026-12-21T16:00:00.000Z",
        },
        {
          googleEventId: "yoga-2",
          calendarId: "primary",
          title: " yoga ",
          allDay: false,
          start: "2026-12-23T15:00:00.000Z",
          end: "2026-12-23T16:00:00.000Z",
        },
      ],
      ackMutations: [],
    });
    const snapshot = await store.readCalendarSnapshot("user:test");
    const original = snapshot.events.find((event) => event.start === "2026-12-21T15:00:00.000Z");
    const inherited = snapshot.events.find((event) => event.start === "2026-12-23T15:00:00.000Z");
    assert.equal(original?.colorId, "2");
    assert.equal(inherited?.colorId, "2");
    assert.equal(inherited?.color, "#7ae7bf");
    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("returns start, end, startTime, and endTime on queued create and update mutations", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, selected: true }],
      events: [],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");

    const timedCreate = await store.queueLocalMutation("user:test", "create", {
      title: "Timed create",
      calendarId: "primary",
      allDay: false,
      start: "2026-12-21T18:00:00.000Z",
      end: "2026-12-21T19:00:00.000Z",
    });
    const allDayCreate = await store.queueLocalMutation("user:test", "create", {
      title: "All-day create",
      calendarId: "primary",
      allDay: true,
      start: "2026-12-22",
      end: "2026-12-23",
    });

    let pull = await store.readRoutinePull();
    const timedCreated = pull.pendingMutations.find((item) => item.id === timedCreate.mutationId);
    assert.equal(timedCreated?.action, "create");
    assert.equal(timedCreated?.payload.start, "2026-12-21T18:00:00.000Z");
    assert.equal(timedCreated?.payload.end, "2026-12-21T19:00:00.000Z");
    assert.equal(timedCreated?.payload.startTime, "2026-12-21T18:00:00.000Z");
    assert.equal(timedCreated?.payload.endTime, "2026-12-21T19:00:00.000Z");
    const allDayCreated = pull.pendingMutations.find((item) => item.id === allDayCreate.mutationId);
    assert.equal(allDayCreated?.action, "create");
    assert.equal(allDayCreated?.payload.start, "2026-12-22");
    assert.equal(allDayCreated?.payload.end, "2026-12-23");
    assert.equal(allDayCreated?.payload.startTime, "2026-12-22");
    assert.equal(allDayCreated?.payload.endTime, "2026-12-23");

    const timedUpdate = await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "Timed create",
        calendarId: "primary",
        allDay: false,
        start: "2026-12-21T20:00:00.000Z",
        end: "2026-12-21T21:00:00.000Z",
      },
      timedCreate.eventId,
    );
    const allDayUpdate = await store.queueLocalMutation(
      "user:test",
      "update",
      {
        title: "All-day create",
        calendarId: "primary",
        allDay: true,
        start: "2026-12-24",
        end: "2026-12-25",
      },
      allDayCreate.eventId,
    );

    pull = await store.readRoutinePull();
    const timedUpdated = pull.pendingMutations.find((item) => item.id === timedUpdate.mutationId);
    assert.equal(timedUpdated?.action, "update");
    assert.equal(timedUpdated?.payload.start, "2026-12-21T20:00:00.000Z");
    assert.equal(timedUpdated?.payload.end, "2026-12-21T21:00:00.000Z");
    assert.equal(timedUpdated?.payload.startTime, "2026-12-21T20:00:00.000Z");
    assert.equal(timedUpdated?.payload.endTime, "2026-12-21T21:00:00.000Z");
    const allDayUpdated = pull.pendingMutations.find((item) => item.id === allDayUpdate.mutationId);
    assert.equal(allDayUpdated?.action, "update");
    assert.equal(allDayUpdated?.payload.start, "2026-12-24");
    assert.equal(allDayUpdated?.payload.end, "2026-12-25");
    assert.equal(allDayUpdated?.payload.startTime, "2026-12-24");
    assert.equal(allDayUpdated?.payload.endTime, "2026-12-25");

    store.setCalendarSqlForTests(null);
    await pg.close();
  });

  it("rejects create and update attempts when start or end is missing or empty", async () => {
    const { store, pg } = await openCalendarStore();
    await store.applyRoutinePush({
      syncedAt: "2026-12-21T15:00:00.000Z",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2027-01-01T00:00:00.000Z",
      calendars: [{ id: "primary", summary: "Home", primary: true, selected: true }],
      events: [],
      ackMutations: [],
    });
    await store.claimCalendarOwner("user:test");

    await assert.rejects(
      () =>
        store.queueLocalMutation("user:test", "create", {
          title: "Missing start",
          calendarId: "primary",
          allDay: false,
          start: "",
          end: "2026-12-21T19:00:00.000Z",
        }),
      /required/,
    );
    await assert.rejects(
      () =>
        store.queueLocalMutation("user:test", "create", {
          title: "Missing end",
          calendarId: "primary",
          allDay: true,
          start: "2026-12-21",
          end: "   ",
        }),
      /required/,
    );

    const created = await store.queueLocalMutation("user:test", "create", {
      title: "Keep me",
      calendarId: "primary",
      allDay: false,
      start: "2026-12-21T18:00:00.000Z",
      end: "2026-12-21T19:00:00.000Z",
    });
    await assert.rejects(
      () =>
        store.queueLocalMutation(
          "user:test",
          "update",
          {
            title: "Keep me",
            calendarId: "primary",
            allDay: false,
            start: "2026-12-21T18:00:00.000Z",
            end: "",
          },
          created.eventId,
        ),
      /required/,
    );
    await assert.rejects(
      () =>
        store.queueLocalMutation(
          "user:test",
          "update",
          {
            title: "Keep me",
            calendarId: "primary",
            allDay: false,
            start: "",
            end: "2026-12-21T19:00:00.000Z",
          },
          created.eventId,
        ),
      /required/,
    );

    const pull = await store.readRoutinePull();
    assert.equal(pull.pendingMutations.length, 1);
    assert.equal(pull.pendingMutations[0]?.id, created.mutationId);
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
