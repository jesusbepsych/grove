import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cashPileBreakdown, cashPileMaxCoverage, layoutCashPile } from "./cash-pile.ts";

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

  it("lays out every visible piece so none is more than 60% covered", () => {
    for (const amount of [0, 99, 100, 249, 250, 999, 1000, 1080, 2100, 2652, 20000]) {
      const pile = cashPileBreakdown(amount, "month-2026-11");
      for (const size of ["sm", "md", "lg"] as const) {
        const layout = layoutCashPile(pile.visible, size);
        assert.equal(layout.items.length, pile.visible.length);
        assert.equal(layout.items.filter((item) => item.kind === "bag").length, pile.visible.filter((piece) => piece.kind === "bag").length);
        assert.equal(layout.items.filter((item) => item.kind === "stack").length, pile.visible.filter((piece) => piece.kind === "stack").length);
        const looseVisible = pile.visible.filter((piece) => piece.kind === "fan" || piece.kind === "bill").length;
        assert.equal(layout.items.filter((item) => item.kind === "fan" || item.kind === "bill").length, looseVisible);
        assert.ok(cashPileMaxCoverage(layout) <= 0.6, `${amount} ${size} coverage ${cashPileMaxCoverage(layout)}`);
      }
    }
    const november = cashPileBreakdown(2652, "month-2026-11");
    assert.equal(november.bags, 2);
    assert.equal(november.stacks, 2);
    assert.equal(november.loose, "fan");
    const layout = layoutCashPile(november.visible, "lg");
    assert.equal(layout.items.filter((item) => item.kind === "bag").length, 2);
    assert.ok(Math.abs(layout.items[0]!.left - layout.items[1]!.left) > layout.items[0]!.width * 0.4);
  });
});
