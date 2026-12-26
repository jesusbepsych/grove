import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUTINE_TIME_ROW_PX } from "./roster-grid.ts";

const botsPage = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
const botPanel = readFileSync(new URL("../../components/grove/bot-panel.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

describe("roster card source", () => {
  it("renders the heart badge as N Runs / 1 Run with a runs-completed aria label", () => {
    assert.match(botsPage, /runsBadgeAriaLabel\(runs\)/);
    assert.match(botsPage, /runsBadgeUnit\(runs\)/);
    assert.match(botsPage, /sessionsBadgeUnit\(runs\)/);
    assert.match(botsPage, /data-runs-badge/);
    assert.match(botsPage, /sampleRunCount/);
    assert.match(botPanel, /Log manual session/);
  });

  it("offers Runs completed in the roster sort dropdown and remembers the choice", () => {
    assert.match(botsPage, /<option value="runs">Runs completed<\/option>/);
    assert.match(botsPage, /readRosterSort\(\)/);
    assert.match(botsPage, /writeRosterSort\(next\)/);
    assert.match(botsPage, /layout=\{!reduceMotion\}/);
  });

  it("uses a three-box Stage / Age / Routines stat row", () => {
    assert.match(botsPage, /gridTemplateColumns: "repeat\(3, minmax\(0, 1fr\)\)"/);
    assert.match(botsPage, /label="Stage"/);
    assert.match(botsPage, /label="Age"/);
    assert.match(botsPage, /label="Routines"/);
    assert.match(botsPage, /rosterRoutineCount\(bot\)/);
  });

  it("pins expanded cards in place with an internal schedule scroller", () => {
    assert.match(botsPage, /getBoundingClientRect\(\)\.height/);
    assert.match(botsPage, /height: `\$\{pinnedHeight\}px`/);
    assert.match(botsPage, /overflow: "hidden"/);
    assert.match(botsPage, /flexDirection: "column"/);
    assert.match(botsPage, /gridColumn: `\$\{placement\.column\} \/ span 1`/);
    assert.match(botsPage, /flex: 1, minHeight: 0, overflowY: "auto"/);
    assert.match(botsPage, /scrollIntoView\(\{ behavior: "smooth", block: "nearest" \}\)/);
    assert.match(botsPage, /data-portrait="56"/);
    assert.match(botsPage, /data-next-row/);
    assert.match(botsPage, /aria-label="Hide schedule"/);
    assert.match(botsPage, /title="Hide schedule"/);
    assert.match(botsPage, /data-hide-schedule=""/);
    assert.doesNotMatch(botsPage, />\s*Hide schedule\s*</);
    assert.match(styles, /\.roster-schedule-scroll \{[\s\S]*flex: 1;[\s\S]*min-height: 0;[\s\S]*overflow-y: auto;/);
  });
});

describe("routine editor source", () => {
  it("keeps the time control on one compact row and drops the duplicate header time", () => {
    assert.equal(ROUTINE_TIME_ROW_PX, 44);
    assert.match(botPanel, /data-time-row=\{routine\.id\}/);
    assert.match(botPanel, /style=\{\{ height: 44 \}\}/);
    assert.match(botPanel, /data-routine-header=\{routine\.id\}/);
    const header = botPanel.slice(
      botPanel.indexOf("data-routine-header"),
      botPanel.indexOf("data-days-row"),
    );
    assert.match(header, /routine\.title/);
    assert.match(header, /role="switch"/);
    assert.doesNotMatch(header, /formatClock/);
  });

  it("renders Daily / Weekdays / Weekends as text links under the Days row", () => {
    const daysAt = botPanel.indexOf("data-days-row");
    const presetsAt = botPanel.indexOf("data-day-presets");
    assert.ok(daysAt >= 0 && presetsAt > daysAt);
    const presets = botPanel.slice(presetsAt, botPanel.indexOf("data-time-row"));
    assert.match(presets, /"Daily"/);
    assert.match(presets, /"Weekdays"/);
    assert.match(presets, /"Weekends"/);
    assert.match(presets, /bg-transparent p-0 text-xs/);
    assert.doesNotMatch(presets, /rounded-full/);
    assert.doesNotMatch(presets, /bg-mist/);
    assert.doesNotMatch(presets, /bg-paper/);
  });
});
