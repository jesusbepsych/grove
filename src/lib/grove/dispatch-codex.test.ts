import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const botsPage = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
const dispatchLog = readFileSync(new URL("../../components/grove/dispatch-log.tsx", import.meta.url), "utf8");
const liveRun = readFileSync(new URL("../../components/grove/live-run.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

describe("dispatch codex source", () => {
  it("opens a centered modal instead of an inline roster dump", () => {
    assert.match(botsPage, /<DispatchCodex/);
    assert.doesNotMatch(botsPage, /<DispatchLog/);
    assert.match(dispatchLog, /data-dispatch-codex/);
    assert.match(dispatchLog, /createPortal/);
    assert.match(dispatchLog, /role="dialog"/);
    assert.match(dispatchLog, /aria-modal="true"/);
    assert.match(dispatchLog, /data-dispatch-close/);
    assert.match(dispatchLog, />\s*Close\s*</);
    assert.doesNotMatch(dispatchLog, /scrollIntoView/);
    assert.doesNotMatch(dispatchLog, /Close log/);
  });

  it("keeps a sticky bot switcher, independent panes, and back to top", () => {
    assert.match(dispatchLog, /data-dispatch-switcher/);
    assert.match(dispatchLog, /data-dispatch-bot-tab/);
    assert.match(dispatchLog, /data-dispatch-rail/);
    assert.match(dispatchLog, /data-dispatch-reader/);
    assert.match(dispatchLog, /data-dispatch-back-to-top/);
    assert.match(dispatchLog, /DISPATCH_BACK_TO_TOP_PX/);
    assert.match(dispatchLog, /Back to top/);
    assert.match(dispatchLog, /main\.style\.overflow = "hidden"/);
    assert.match(dispatchLog, /main\.scrollTop = mainTop/);
    assert.match(styles, /\.dispatch-codex \{/);
    assert.match(styles, /\.dispatch-table-wrap \{[\s\S]*overflow-x: auto;/);
  });

  it("opens the Codex from a Home live-run chip", () => {
    assert.match(liveRun, /dispatch: true/);
    assert.match(botsPage, /dispatch:/);
    assert.match(botsPage, /setDispatchBotId\(focusBotId\)/);
  });
});
