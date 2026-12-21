import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BASE_HOUR_PX, GRID_END_HOUR, GRID_START_HOUR, MAX_CLUSTER_BLOCK_PX, uniformHourHeights } from "./hours.ts";
import type { SourceSpan } from "./composite.ts";
import {
  companionChipBox,
  layoutWeekDay,
  type TimedEventSpan,
} from "./week-layout.ts";

const HEIGHTS = uniformHourHeights(GRID_START_HOUR, GRID_END_HOUR);
const WIDE = 160;

function event(
  id: string,
  start: number,
  end: number,
  title = id,
  extra: Partial<TimedEventSpan> = {},
): TimedEventSpan {
  return {
    id,
    title,
    start,
    end,
    duration: end - start,
    color: extra.color ?? "#5484ed",
    ...extra,
  };
}

function bot(id: string, start: number, name: string): SourceSpan {
  return {
    id,
    title: `${name} run`,
    start,
    end: start + 50,
    source: "bot",
    color: "#0e7c72",
    botId: id,
    botName: name,
  };
}

function jot(id: string, start: number, title: string): SourceSpan {
  return {
    id,
    title,
    start,
    end: start + 30,
    source: "jot",
    color: "#e07a3d",
  };
}

describe("layoutWeekDay", () => {
  it("gives a 4-hour 9:30–13:30 event a proportional height across four hours", () => {
    const layout = layoutWeekDay({
      events: [event("behavioral", 9 * 60 + 30, 13 * 60 + 30, "Behavioral Work: R.B")],
      companions: [],
      columnWidth: WIDE,
      heights: HEIGHTS,
    });
    assert.equal(layout.events.length, 1);
    assert.equal(layout.events[0]?.height, 4 * BASE_HOUR_PX);
    assert.ok((layout.events[0]?.height ?? 0) > MAX_CLUSTER_BLOCK_PX);
    assert.equal(layout.events[0]?.top, 3.5 * BASE_HOUR_PX);
  });

  it("splits overlapping timed events into side-by-side columns", () => {
    const layout = layoutWeekDay({
      events: [
        event("pair", 10 * 60, 11 * 60, "Studio pairing"),
        event("call", 10 * 60 + 30, 11 * 60 + 15, "Call with Ren"),
      ],
      companions: [],
      columnWidth: WIDE,
      heights: HEIGHTS,
    });
    assert.equal(layout.overflow.length, 0);
    assert.deepEqual(
      layout.events.map((entry) => [entry.item.id, entry.col, entry.cols]),
      [
        ["pair", 0, 2],
        ["call", 1, 2],
      ],
    );
  });

  it("keeps bot runs during a 4-hour event off the event block", () => {
    const layout = layoutWeekDay({
      events: [event("behavioral", 9 * 60 + 30, 13 * 60 + 30, "Behavioral Work: R.B")],
      companions: [bot("mara", 9 * 60 + 30, "Mara"), jot("note", 11 * 60, "Stretch")],
      columnWidth: WIDE,
      heights: HEIGHTS,
    });
    assert.equal(layout.events.length, 1);
    assert.equal(layout.events[0]?.item.title, "Behavioral Work: R.B");
    assert.equal(layout.companions.length, 2);
    assert.ok(layout.companions.every((chip) => chip.overlay));
    assert.deepEqual(
      layout.companions.map((chip) => chip.kind).sort(),
      ["bot", "jot"],
    );
    assert.equal(
      layout.companions.find((chip) => chip.kind === "bot")?.items.some((item) => item.source === "google"),
      false,
    );
  });

  it("clusters simultaneous bot runs into one companion chip", () => {
    const layout = layoutWeekDay({
      events: [],
      companions: [bot("pip", 8 * 60, "Pip"), bot("otto", 8 * 60 + 15, "Otto")],
      columnWidth: WIDE,
      heights: HEIGHTS,
    });
    assert.equal(layout.companions.length, 1);
    assert.equal(layout.companions[0]?.title, "2 bots");
    assert.equal(layout.companions[0]?.overlay, false);
  });

  it("insets an event title when a bot chip overlays the block", () => {
    const layout = layoutWeekDay({
      events: [event("standup", 8 * 60, 8 * 60 + 45, "Morning standup")],
      companions: [bot("pip", 8 * 60, "Pip"), bot("otto", 8 * 60 + 15, "Otto")],
      columnWidth: WIDE,
      heights: HEIGHTS,
    });
    assert.ok((layout.events[0]?.titleInset ?? 0) > 0);
    assert.equal(layout.companions[0]?.overlay, true);
  });
});

describe("companionChipBox", () => {
  it("uses a full-width chip when the slot has no event and a right-aligned pill on overlap", () => {
    const open = companionChipBox({ overlay: false, kind: "bot", items: [] }, 120);
    const overlap = companionChipBox(
      {
        overlay: true,
        kind: "bot",
        items: [
          { id: "pip", title: "Pip", start: 0, end: 50, source: "bot", color: "#0e7c72" },
          { id: "otto", title: "Otto", start: 15, end: 65, source: "bot", color: "#0e7c72" },
        ],
      },
      120,
    );
    assert.equal(open.left, 2);
    assert.equal(open.width, 116);
    assert.ok(overlap.left > open.left);
    assert.ok(overlap.width < open.width);
    assert.equal(overlap.left + overlap.width, 118);
  });
});
