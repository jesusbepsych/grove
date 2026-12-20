import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { RAIL_OPEN_MIN_WIDTH, defaultRailOpen } from "./rail.ts";

describe("defaultRailOpen", () => {
  it("keeps the day rail collapsed under 1400px", () => {
    assert.equal(defaultRailOpen(1399), false);
    assert.equal(defaultRailOpen(1280), false);
    assert.equal(defaultRailOpen(390), false);
  });

  it("opens the day rail at 1400px and wider", () => {
    assert.equal(RAIL_OPEN_MIN_WIDTH, 1400);
    assert.equal(defaultRailOpen(1400), true);
    assert.equal(defaultRailOpen(1600), true);
  });
});
