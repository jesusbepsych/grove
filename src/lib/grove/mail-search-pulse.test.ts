import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  idleMailSearchPulse,
  MAIL_SEARCH_PULSE_MS,
  mailSearchPulseDurationMs,
  settleMailSearchPulse,
  triggerMailSearchPulse,
} from "./mail-search-pulse.ts";

describe("mail search pulse", () => {
  it("restarts the search-input cue on every courier tap, including a repeat tap", () => {
    const first = triggerMailSearchPulse(idleMailSearchPulse());
    assert.equal(first.active, true);
    assert.equal(first.token, 1);

    const switched = triggerMailSearchPulse(first);
    assert.equal(switched.active, true);
    assert.equal(switched.token, 2);

    const sameCourierAgain = triggerMailSearchPulse(switched);
    assert.equal(sameCourierAgain.active, true);
    assert.equal(sameCourierAgain.token, 3);

    const settled = settleMailSearchPulse(sameCourierAgain);
    assert.equal(settled.active, false);
    assert.equal(settled.token, 3);

    const afterSettle = triggerMailSearchPulse(settled);
    assert.equal(afterSettle.active, true);
    assert.equal(afterSettle.token, 4);
  });

  it("holds the light-green cue for about three seconds", () => {
    assert.equal(MAIL_SEARCH_PULSE_MS, 3000);
    assert.equal(mailSearchPulseDurationMs() >= 2000, true);
    assert.equal(mailSearchPulseDurationMs() <= 4000, true);
  });

  it("wires the Mail Panel search input to the pulse and reduced-motion highlight", () => {
    const mailroom = readFileSync(new URL("../../components/grove/mailroom.tsx", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

    assert.match(mailroom, /<input[\s\S]*data-mail-search="true"/);
    assert.match(mailroom, /data-mail-search-pulse/);
    assert.match(mailroom, /mail-search-pulse/);
    assert.match(mailroom, /triggerMailSearchPulse/);
    assert.match(mailroom, /placeholder="Search this inbox"/);
    assert.doesNotMatch(mailroom, /data-mail-search="true"[\s\S]*Search\n/);
    assert.doesNotMatch(mailroom, />\s*Search\s*</);
    assert.match(styles, /\.mail-search-pulse/);
    assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.mail-search-pulse/);
  });
});
