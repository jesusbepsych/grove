import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COMPOSITE_LINE_CAP,
  buildComposite,
  buildCompositeLines,
  capCompositeLines,
  clusterOverlaps,
  layoutWeekSources,
  unionRange,
  type SourceSpan,
} from "./composite.ts";

function item(
  id: string,
  source: SourceSpan["source"],
  start: number,
  end: number,
  title = id,
  extra: Partial<SourceSpan> = {},
): SourceSpan {
  return {
    id,
    title,
    start,
    end,
    source,
    color: extra.color ?? (source === "google" ? "#5484ed" : source === "bot" ? "#0e7c72" : "#e07a3d"),
    ...extra,
  };
}

describe("unionRange", () => {
  it("spans the union of overlapping source times", () => {
    assert.deepEqual(
      unionRange([
        { start: 60, end: 110 },
        { start: 90, end: 150 },
        { start: 80, end: 100 },
      ]),
      { start: 60, end: 150 },
    );
  });
});

describe("clusterOverlaps", () => {
  it("groups transitive overlaps and leaves a later gap separate", () => {
    const clusters = clusterOverlaps([
      item("a", "google", 60, 100),
      item("b", "bot", 90, 130),
      item("c", "google", 200, 240),
    ]);
    assert.equal(clusters.length, 2);
    assert.deepEqual(
      clusters[0]?.map((entry) => entry.id),
      ["a", "b"],
    );
    assert.deepEqual(
      clusters[1]?.map((entry) => entry.id),
      ["c"],
    );
  });
});

describe("buildCompositeLines", () => {
  it("orders Google events, then one aggregated bot line, then jots", () => {
    const lines = buildCompositeLines([
      item("jot-1", "jot", 60, 90, "Water the fern"),
      item("bot-2", "bot", 70, 120, "Inbox triage", { botName: "Otto", botId: "otto" }),
      item("g-2", "google", 80, 140, "Call with Ren"),
      item("bot-1", "bot", 60, 110, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("g-1", "google", 60, 120, "Studio pairing"),
    ]);
    assert.deepEqual(
      lines.map((line) => [line.source, line.title]),
      [
        ["google", "Studio pairing"],
        ["google", "Call with Ren"],
        ["bot", "2 bot runs"],
        ["jot", "Water the fern"],
      ],
    );
  });

  it("aggregates identical-source bot runs into one line", () => {
    const lines = buildCompositeLines([
      item("bot-a", "bot", 60, 110, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("bot-b", "bot", 75, 125, "Inbox triage", { botName: "Otto", botId: "otto" }),
    ]);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.source, "bot");
    assert.equal(lines[0]?.title, "2 bot runs");
    assert.deepEqual(lines[0]?.itemIds, ["bot-a", "bot-b"]);
    assert.deepEqual(lines[0]?.botIds, ["pip", "otto"]);
  });

  it("keeps a lone bot run labeled with the bot name", () => {
    const lines = buildCompositeLines([
      item("bot-a", "bot", 60, 110, "Morning brief", { botName: "Pip", botId: "pip" }),
    ]);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.title, "Pip");
    assert.deepEqual(lines[0]?.botIds, ["pip"]);
  });

  it("aggregates identical-source jots in the same slot", () => {
    const lines = buildCompositeLines([
      item("j1", "jot", 60, 90, "Water the fern"),
      item("j2", "jot", 70, 100, "Return books"),
    ]);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.source, "jot");
    assert.equal(lines[0]?.title, "Water the fern · Return books");
  });
});

describe("capCompositeLines", () => {
  it("keeps four visible lines and moves the rest behind +N more", () => {
    const lines = buildCompositeLines([
      item("g1", "google", 60, 120, "One"),
      item("g2", "google", 65, 125, "Two"),
      item("g3", "google", 70, 130, "Three"),
      item("g4", "google", 75, 135, "Four"),
      item("bot", "bot", 60, 110, "Edit pass", { botName: "Mara" }),
      item("jot", "jot", 60, 80, "Pack bag"),
    ]);
    const capped = capCompositeLines(lines);
    assert.equal(capped.visibleLines.length, COMPOSITE_LINE_CAP);
    assert.equal(capped.hiddenLines.length, 2);
    assert.deepEqual(
      capped.visibleLines.map((line) => line.title),
      ["One", "Two", "Three", "Four"],
    );
    assert.deepEqual(
      capped.hiddenLines.map((line) => line.source),
      ["bot", "jot"],
    );
  });
});

describe("buildComposite", () => {
  it("uses the union range and a primary Google spine color", () => {
    const block = buildComposite([
      item("g", "google", 90, 150, "Critique", { color: "#ffb878" }),
      item("bot", "bot", 60, 110, "Sketch hour", { botName: "Nia", color: "#0e7c72" }),
    ]);
    assert.equal(block.start, 60);
    assert.equal(block.end, 150);
    assert.equal(block.spineColor, "#ffb878");
    assert.deepEqual(block.sources, ["google", "bot"]);
  });
});

describe("layoutWeekSources", () => {
  it("leaves Google-only overlaps for column packing", () => {
    const layout = layoutWeekSources([
      item("g1", "google", 60, 120),
      item("g2", "google", 90, 150),
    ]);
    assert.equal(layout.stacks.length, 0);
    assert.equal(layout.googleOnly.length, 2);
  });

  it("aggregates overlapping bot-only runs into one stack", () => {
    const layout = layoutWeekSources([
      item("bot-a", "bot", 60, 110, "Morning brief", { botName: "Pip" }),
      item("bot-b", "bot", 75, 125, "Inbox triage", { botName: "Otto" }),
    ]);
    assert.equal(layout.googleOnly.length, 0);
    assert.equal(layout.stacks.length, 1);
    assert.equal(layout.stacks[0]?.start, 60);
    assert.equal(layout.stacks[0]?.end, 125);
    assert.equal(layout.stacks[0]?.lines.length, 1);
    assert.equal(layout.stacks[0]?.lines[0]?.source, "bot");
  });

  it("builds a composite when Google events overlap a bot run", () => {
    const layout = layoutWeekSources([
      item("g1", "google", 90, 150, "Roadmap"),
      item("g2", "google", 100, 160, "Budget sync"),
      item("bot", "bot", 90, 140, "Edit pass", { botName: "Mara" }),
    ]);
    assert.equal(layout.googleOnly.length, 0);
    assert.equal(layout.stacks.length, 1);
    assert.deepEqual(
      layout.stacks[0]?.lines.map((line) => line.source),
      ["google", "google", "bot"],
    );
    assert.equal(layout.stacks[0]?.start, 90);
    assert.equal(layout.stacks[0]?.end, 160);
  });
});
