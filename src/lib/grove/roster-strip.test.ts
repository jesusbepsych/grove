import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ROSTER_CARD_SLOT,
  fadeMaskAttribute,
  fadeMaskState,
  overflowViewportWidth,
  readRosterScroll,
  resetRosterScroll,
  rosterContentWidth,
  rosterOverflows,
  stripAvailableWidth,
  visibleCapacity,
  writeRosterScroll,
} from "./roster-strip.ts";

describe("visibleCapacity", () => {
  it("uses floor(availableWidth / 108) inside the 3–6 clamp", () => {
    assert.equal(ROSTER_CARD_SLOT, 108);
    assert.equal(visibleCapacity(4 * 108), 4);
    assert.equal(visibleCapacity(5 * 108 + 40), 5);
    assert.equal(visibleCapacity(539), 4);
  });

  it("floors at 3 on narrow widths and caps at 6 on very wide ones", () => {
    assert.equal(visibleCapacity(0), 3);
    assert.equal(visibleCapacity(200), 3);
    assert.equal(visibleCapacity(323), 3);
    assert.equal(visibleCapacity(6 * 108), 6);
    assert.equal(visibleCapacity(8 * 108), 6);
    assert.equal(visibleCapacity(2000), 6);
  });
});

describe("rosterOverflows", () => {
  it("detects overflow when card count exceeds visible capacity", () => {
    assert.equal(rosterOverflows(4, 3), true);
    assert.equal(rosterOverflows(7, 6), true);
    assert.equal(rosterOverflows(8, 6), true);
    assert.equal(rosterOverflows(3, 3), false);
    assert.equal(rosterOverflows(6, 6), false);
  });

  it("also overflows when the cards cannot fully fit the strip", () => {
    const threeCards = rosterContentWidth(3);
    assert.equal(rosterOverflows(3, 3, threeCards), false);
    assert.equal(rosterOverflows(3, 3, threeCards - 12), true);
  });
});

describe("fadeMaskState", () => {
  it("shows no mask when the strip is not overflowing", () => {
    assert.deepEqual(fadeMaskState(0, 400, 400), { left: false, right: false });
    assert.equal(fadeMaskAttribute(fadeMaskState(0, 400, 400)), "none");
  });

  it("masks the right edge at the start, both edges in the middle, and the left edge at the end", () => {
    assert.deepEqual(fadeMaskState(0, 400, 800), { left: false, right: true });
    assert.equal(fadeMaskAttribute(fadeMaskState(0, 400, 800)), "right");

    assert.deepEqual(fadeMaskState(120, 400, 800), { left: true, right: true });
    assert.equal(fadeMaskAttribute(fadeMaskState(120, 400, 800)), "both");

    assert.deepEqual(fadeMaskState(400, 400, 800), { left: true, right: false });
    assert.equal(fadeMaskAttribute(fadeMaskState(400, 400, 800)), "left");
  });
});

describe("session roster scroll", () => {
  it("keeps scroll position in memory for the session and resets only when cleared", () => {
    resetRosterScroll();
    assert.equal(readRosterScroll(), 0);
    writeRosterScroll(216);
    assert.equal(readRosterScroll(), 216);
    writeRosterScroll(48);
    assert.equal(readRosterScroll(), 48);
    resetRosterScroll();
    assert.equal(readRosterScroll(), 0);
  });
});

describe("strip layout helpers", () => {
  it("reserves the pinned Connect card and gap from the roster row", () => {
    assert.equal(stripAvailableWidth(636 + 12 + 96), 636);
  });

  it("sizes an overflowing viewport to capacity cards plus a partial peek", () => {
    assert.equal(overflowViewportWidth(900, 6), rosterContentWidth(6) + 48);
    assert.equal(overflowViewportWidth(250, 3), 250);
  });
});
