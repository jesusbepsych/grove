import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashPileBreakdown } from "./cash-pile.ts";

describe("cash pile breakdown", () => {
  it("shows nothing at $0", () => {
    const pile = cashPileBreakdown(0);
    assert.equal(pile.bags, 0);
    assert.equal(pile.stacks, 0);
    assert.equal(pile.loose, null);
    assert.equal(pile.pieces.length, 0);
  });

  it("uses a single bill below $100 and a fan from $100", () => {
    assert.equal(cashPileBreakdown(99).loose, "bill");
    assert.equal(cashPileBreakdown(99).pieces[0]?.kind, "bill");
    assert.equal(cashPileBreakdown(100).loose, "fan");
    assert.equal(cashPileBreakdown(249).loose, "fan");
    assert.equal(cashPileBreakdown(249).stacks, 0);
  });

  it("turns $250 into one stack and $999 into three stacks plus a fan", () => {
    const stack = cashPileBreakdown(250);
    assert.equal(stack.stacks, 1);
    assert.equal(stack.bags, 0);
    assert.equal(stack.loose, null);
    const nearBag = cashPileBreakdown(999);
    assert.equal(nearBag.bags, 0);
    assert.equal(nearBag.stacks, 3);
    assert.equal(nearBag.remainder, 249);
    assert.equal(nearBag.loose, "fan");
  });

  it("matches the Counting House examples", () => {
    const thousand = cashPileBreakdown(1000);
    assert.equal(thousand.bags, 1);
    assert.equal(thousand.stacks, 0);
    assert.equal(thousand.loose, null);

    const twentyOne = cashPileBreakdown(2100);
    assert.equal(twentyOne.bags, 2);
    assert.equal(twentyOne.stacks, 0);
    assert.equal(twentyOne.remainder, 100);
    assert.equal(twentyOne.loose, "fan");

    const tenEighty = cashPileBreakdown(1080);
    assert.equal(tenEighty.bags, 1);
    assert.equal(tenEighty.stacks, 0);
    assert.equal(tenEighty.remainder, 80);
    assert.equal(tenEighty.loose, "bill");

    const sevenFifty = cashPileBreakdown(750);
    assert.equal(sevenFifty.bags, 0);
    assert.equal(sevenFifty.stacks, 3);
    assert.equal(sevenFifty.loose, null);
  });

  it("caps a large pile and reports overflow", () => {
    const pile = cashPileBreakdown(20000, "month");
    assert.equal(pile.bags, 20);
    assert.equal(pile.visible.length, 12);
    assert.equal(pile.overflow, 8);
    const again = cashPileBreakdown(20000, "month");
    assert.deepEqual(
      pile.visible.map((piece) => piece.src),
      again.visible.map((piece) => piece.src),
    );
  });
});
