import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  cronOccursOnDate,
  describeCron,
  isStandardWeeklyCron,
  nextCronRun,
  normalizeCronSchedule,
  parseCron,
  parseStandardWeeklyCron,
  weeklyCronToSchedule,
  weeklyScheduleToCron,
} from "./cron-schedule.ts";

describe("cron schedule mapping", () => {
  it("maps standard weekly and daily crons to days and time", () => {
    assert.deepEqual(weeklyCronToSchedule("0 8 * * 1-5"), { days: [1, 2, 3, 4, 5], time: "08:00" });
    assert.deepEqual(parseStandardWeeklyCron("30 9 * * *"), {
      minute: 30,
      hour: 9,
      days: [0, 1, 2, 3, 4, 5, 6],
    });
    assert.equal(weeklyScheduleToCron([1, 2, 3, 4, 5], "08:00"), "0 8 * * 1,2,3,4,5");
    assert.equal(weeklyScheduleToCron([0, 1, 2, 3, 4, 5, 6], "21:00"), "0 21 * * *");
    assert.equal(isStandardWeeklyCron("0 8 * * 1-5"), true);
  });

  it("keeps complex crons and webhook triggers readable without treating them as weekly", () => {
    assert.equal(isStandardWeeklyCron("0 21 16,28-31 * *"), false);
    assert.equal(weeklyCronToSchedule("0 21 16,28-31 * *"), null);
    assert.match(describeCron("0 21 16,28-31 * *", "America/Chicago"), /16, 28–31/);
    assert.match(describeCron("0 21 16,28-31 * *", "America/Chicago"), /America\/Chicago/);
    assert.equal(describeCron(null, null, "webhook"), "Runs when Grove or another webhook asks.");
  });

  it("computes the next run in the routine timezone", () => {
    const from = new Date("2026-12-21T15:00:00.000Z");
    const next = nextCronRun("0 8 * * 1-5", from, "America/Chicago");
    assert.ok(next);
    assert.equal(next?.toISOString(), "2026-12-22T14:00:00.000Z");
    const monthDay = new Date("2026-12-16T12:00:00.000Z");
    assert.equal(cronOccursOnDate("0 21 16,28-31 * *", monthDay, "UTC"), true);
    const otherDay = new Date("2026-12-17T12:00:00.000Z");
    assert.equal(cronOccursOnDate("0 21 16,28-31 * *", otherDay, "UTC"), false);
  });

  it("strips CRON_TZ prefixes so next-run math still works", () => {
    assert.deepEqual(normalizeCronSchedule("CRON_TZ=America/Los_Angeles 0 15 * * 3"), {
      cron: "0 15 * * 3",
      timezone: "America/Los_Angeles",
    });
    assert.deepEqual(parseCron("CRON_TZ=America/Los_Angeles 0 15 * * 3")?.hours, [15]);
    assert.equal(isStandardWeeklyCron("CRON_TZ=America/Los_Angeles 0 15 * * 3"), true);
    const from = new Date("2026-12-22T18:00:00.000Z");
    const next = nextCronRun("CRON_TZ=America/Los_Angeles 0 15 * * 3", from);
    assert.ok(next);
    assert.equal(next?.toISOString(), "2026-12-23T23:00:00.000Z");
    assert.match(describeCron("CRON_TZ=America/Los_Angeles 0 15 * * 3"), /Wednesday/);
    assert.match(describeCron("CRON_TZ=America/Los_Angeles 0 15 * * 3"), /America\/Los_Angeles/);
  });
});
