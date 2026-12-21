import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildClusterLines,
  buildComposite,
  buildCompositeLines,
  clusterLineCount,
  clusterOverlaps,
  clusterTimedItems,
  flattenClusterLines,
  layoutWeekSources,
  spineColorFor,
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

describe("clusterTimedItems", () => {
  it("clusters every timed source together instead of splitting Google from bots", () => {
    const clusters = clusterTimedItems([
      item("standup", "google", 8 * 60, 8 * 60 + 45, "Morning standup"),
      item("pip", "bot", 8 * 60, 8 * 60 + 50, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("otto", "bot", 8 * 60 + 15, 8 * 60 + 65, "Inbox triage", { botName: "Otto", botId: "otto" }),
    ]);
    assert.equal(clusters.length, 1);
    assert.deepEqual(
      clusters[0]?.map((entry) => entry.id).sort(),
      ["otto", "pip", "standup"],
    );
  });

  it("merges 8:00 and 8:30 bot runs into one cluster even when minutes do not overlap", () => {
    const clusters = clusterTimedItems([
      item("a", "bot", 8 * 60, 8 * 60 + 10, "A", { botName: "Pip", botId: "pip" }),
      item("b", "bot", 8 * 60 + 30, 8 * 60 + 40, "B", { botName: "Otto", botId: "otto" }),
      item("c", "bot", 8 * 60 + 5, 8 * 60 + 12, "C", { botName: "Nia", botId: "nia" }),
      item("d", "bot", 8 * 60 + 35, 8 * 60 + 42, "D", { botName: "Lumen", botId: "lumen" }),
    ]);
    assert.equal(clusters.length, 1);
    assert.equal(clusters[0]?.length, 4);
  });
});

describe("buildClusterLines", () => {
  it("emits events, then bots, then jots in the structured lines object", () => {
    const lines = buildClusterLines([
      item("jot-1", "jot", 60, 90, "Water the fern"),
      item("bot-2", "bot", 70, 120, "Inbox triage", { botName: "Otto", botId: "otto" }),
      item("g-2", "google", 80, 140, "Call with Ren"),
      item("bot-1", "bot", 60, 110, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("g-1", "google", 60, 120, "Studio pairing"),
    ]);
    assert.deepEqual(
      lines.events.map((line) => line.title),
      ["Studio pairing", "Call with Ren"],
    );
    assert.deepEqual(
      lines.bots.map((line) => line.title),
      ["2 bots"],
    );
    assert.deepEqual(
      lines.jots.map((line) => line.title),
      ["Water the fern"],
    );
    assert.deepEqual(
      flattenClusterLines(lines).map((line) => [line.source, line.title]),
      [
        ["google", "Studio pairing"],
        ["google", "Call with Ren"],
        ["bot", "2 bots"],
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
    assert.equal(lines[0]?.title, "2 bots");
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
});

describe("buildComposite", () => {
  it("builds one cluster block with a structured lines object and a single spine color", () => {
    const block = buildComposite([
      item("g", "google", 90, 150, "Critique", { color: "#ffb878" }),
      item("bot", "bot", 60, 110, "Sketch hour", { botName: "Nia", color: "#0e7c72" }),
      item("jot", "jot", 70, 90, "Pack bag", { color: "#e07a3d" }),
    ]);
    assert.equal(block.start, 60);
    assert.equal(block.end, 150);
    assert.equal(block.spineColor, "#ffb878");
    assert.deepEqual(block.sources, ["google", "bot", "jot"]);
    assert.equal(block.lines.events[0]?.title, "Critique");
    assert.equal(block.lines.bots[0]?.title, "Nia");
    assert.equal(block.lines.jots[0]?.title, "Pack bag");
    assert.equal(clusterLineCount(block.lines), 3);
  });
});

describe("layoutWeekSources", () => {
  it("keeps overlapping Google events as separate blocks for column layout", () => {
    const layout = layoutWeekSources([
      item("g1", "google", 60, 120, "Studio pairing"),
      item("g2", "google", 90, 150, "Call with Ren"),
    ]);
    assert.equal(layout.blocks.length, 2);
    assert.deepEqual(
      layout.blocks.map((block) => block.lines.events[0]?.title),
      ["Studio pairing", "Call with Ren"],
    );
    assert.equal(layout.blocks[0]?.lines.bots.length, 0);
    assert.equal(layout.blocks[1]?.lines.bots.length, 0);
  });

  it("aggregates overlapping bot-only runs into one stack", () => {
    const layout = layoutWeekSources([
      item("bot-a", "bot", 60, 110, "Morning brief", { botName: "Pip" }),
      item("bot-b", "bot", 75, 125, "Inbox triage", { botName: "Otto" }),
    ]);
    assert.equal(layout.blocks.length, 1);
    assert.equal(layout.blocks[0]?.start, 60);
    assert.equal(layout.blocks[0]?.end, 125);
    assert.equal(layout.blocks[0]?.lines.bots.length, 1);
    assert.equal(layout.blocks[0]?.lines.bots[0]?.title, "2 bots");
  });

  it("keeps Google events separate from overlapping bot runs", () => {
    const layout = layoutWeekSources([
      item("g1", "google", 90, 150, "Roadmap"),
      item("g2", "google", 100, 160, "Budget sync"),
      item("bot", "bot", 90, 140, "Edit pass", { botName: "Mara" }),
    ]);
    assert.equal(layout.blocks.length, 3);
    assert.deepEqual(
      layout.blocks.map((block) => block.sources.join(",")),
      ["google", "google", "bot"],
    );
    assert.equal(layout.blocks[2]?.lines.bots[0]?.title, "Mara");
  });

  it("keeps Thursday 8 AM bots off the overlapping Quick ping event", () => {
    const layout = layoutWeekSources([
      item("quick", "google", 9 * 60, 9 * 60 + 10, "Quick ping", { color: "#dc2127" }),
      item("pip", "bot", 8 * 60, 8 * 60 + 50, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("otto", "bot", 8 * 60 + 15, 8 * 60 + 65, "Inbox triage", { botName: "Otto", botId: "otto" }),
    ]);
    assert.equal(layout.blocks.length, 2);
    const eventBlock = layout.blocks.find((block) => block.sources.includes("google"));
    const botBlock = layout.blocks.find((block) => block.sources.includes("bot"));
    assert.equal(eventBlock?.spineColor, "#dc2127");
    assert.deepEqual(
      eventBlock?.lines.events.map((line) => line.title),
      ["Quick ping"],
    );
    assert.equal(eventBlock?.lines.bots.length, 0);
    assert.equal(botBlock?.start, 8 * 60);
    assert.deepEqual(
      botBlock?.lines.bots.map((line) => line.title),
      ["2 bots"],
    );
  });

  it("keeps Tuesday Morning standup separate from the 2 bot runs", () => {
    const layout = layoutWeekSources([
      item("standup", "google", 8 * 60, 8 * 60 + 45, "Morning standup", { color: "#5484ed" }),
      item("pip", "bot", 8 * 60, 8 * 60 + 50, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("otto", "bot", 8 * 60 + 15, 8 * 60 + 65, "Inbox triage", { botName: "Otto", botId: "otto" }),
    ]);
    assert.equal(layout.blocks.length, 2);
    const eventBlock = layout.blocks.find((block) => block.sources.includes("google"));
    const botBlock = layout.blocks.find((block) => block.sources.includes("bot"));
    assert.equal(eventBlock?.spineColor, "#5484ed");
    assert.equal(eventBlock?.lines.events[0]?.title, "Morning standup");
    assert.equal(eventBlock?.lines.bots.length, 0);
    assert.equal(botBlock?.lines.bots[0]?.title, "2 bots");
  });
});

describe("8:00 and 8:30 cluster merge", () => {
  it("emits one 4 bots line for Wednesday and Thursday 8:00 plus 8:30", () => {
    const layout = layoutWeekSources([
      item("pip", "bot", 8 * 60, 8 * 60 + 10, "Morning brief", { botName: "Pip", botId: "pip" }),
      item("otto", "bot", 8 * 60 + 15, 8 * 60 + 25, "Inbox triage", { botName: "Otto", botId: "otto" }),
      item("nia", "bot", 8 * 60 + 30, 8 * 60 + 40, "Late brief", { botName: "Nia", botId: "nia" }),
      item("lumen", "bot", 8 * 60 + 30, 8 * 60 + 40, "Late check-in", { botName: "Lumen", botId: "lumen" }),
    ]);
    assert.equal(layout.blocks.length, 1);
    assert.equal(layout.blocks[0]?.spineColor, "#0e7c72");
    assert.equal(layout.blocks[0]?.lines.bots.length, 1);
    assert.equal(layout.blocks[0]?.lines.bots[0]?.title, "4 bots");
    assert.equal(
      layout.blocks.flatMap((block) => block.lines.bots.map((line) => line.title)).filter((title) => title === "2 bots")
        .length,
      0,
    );
  });

  it("keeps a single bot line through 6 runs and splits only past 6", () => {
    const six = Array.from({ length: 6 }, (_, index) =>
      item(`b${index}`, "bot", 8 * 60 + index, 8 * 60 + 10 + index, `Run ${index}`, {
        botName: `Bot ${index}`,
        botId: `bot-${index}`,
      }),
    );
    const seven = [
      ...six,
      item("b6", "bot", 8 * 60 + 6, 8 * 60 + 16, "Run 6", { botName: "Bot 6", botId: "bot-6" }),
    ];
    assert.equal(layoutWeekSources(six).blocks[0]?.lines.bots.length, 1);
    assert.equal(layoutWeekSources(six).blocks[0]?.lines.bots[0]?.title, "6 bots");
    const split = layoutWeekSources(seven).blocks[0]?.lines.bots ?? [];
    assert.equal(split.length, 2);
    assert.equal(split[0]?.title, "6 bots");
    assert.equal(split[1]?.title, "Bot 6");
  });
});

describe("spineColorFor", () => {
  it("prefers Google, then jot, then bot", () => {
    assert.equal(
      spineColorFor([
        item("g", "google", 60, 90, "Meet", { color: "#dc2127" }),
        item("j", "jot", 60, 80, "Note", { color: "#e07a3d" }),
        item("b", "bot", 60, 90, "Run", { color: "#0e7c72" }),
      ]),
      "#dc2127",
    );
    assert.equal(
      spineColorFor([
        item("j", "jot", 60, 80, "Note", { color: "#e07a3d" }),
        item("b", "bot", 60, 90, "Run", { color: "#0e7c72" }),
      ]),
      "#e07a3d",
    );
  });
});
