import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { botDescriptorText, normalizeBotDescriptor } from "./bot-descriptor.ts";

describe("bot descriptors", () => {
  it("trims, caps length, and treats blank text as the default", () => {
    assert.equal(normalizeBotDescriptor("  Finds quiet sources.  "), "Finds quiet sources.");
    assert.equal(normalizeBotDescriptor("   "), null);
    assert.equal(normalizeBotDescriptor(""), null);
    assert.equal(normalizeBotDescriptor("x".repeat(100))?.length, 80);
    assert.equal(
      botDescriptorText({ role: "research", descriptor: null }),
      "Finds and files what you asked.",
    );
    assert.equal(
      botDescriptorText({ role: "wellness", descriptor: "Come back to yourself." }),
      "Come back to yourself.",
    );
  });

  it("renders an inline editor with a muted pencil on roster cards and the bot panel", () => {
    const roster = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/grove/bot-panel.tsx", import.meta.url), "utf8");
    const editor = readFileSync(new URL("../../components/grove/bot-descriptor.tsx", import.meta.url), "utf8");
    assert.match(roster, /<BotDescriptor bot=\{bot\} \/>/);
    assert.match(panel, /<BotDescriptor bot=\{bot\} \/>/);
    assert.match(editor, /data-bot-descriptor-pencil/);
    assert.match(editor, /text-stone-400/);
    assert.match(editor, /setGrokBotDescriptor/);
    assert.match(editor, /setBotDescriptor/);
  });
});
