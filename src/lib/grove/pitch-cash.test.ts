import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CONVERSION_COUNT,
  CONVERSION_THRESHOLD,
  PILE_VALUE,
  bagBellyWidth,
  bagTierForAmount,
  cashKindForAmount,
  layoutPitchCash,
  pileCountForAmount,
  bagCountForAmount,
  pitchAriaLabel,
  pitchCashModel,
  tieConditionForStatus,
  formatCashTag,
} from "./pitch-cash.ts";
import {
  MAX_CASH_IN_ROW,
  cashItemsInHorizontalLine,
  layoutCashCluster,
} from "./pitch-cash-layout.ts";

describe("pitch cash model", () => {
  it("keeps pile and conversion constants in one place", () => {
    assert.equal(PILE_VALUE, 200);
    assert.equal(CONVERSION_COUNT, 5);
    assert.equal(CONVERSION_THRESHOLD, 1000);
    const source = readFileSync(new URL("./pitch-cash.ts", import.meta.url), "utf8");
    assert.match(source, /export const PILE_VALUE = 200/);
    assert.match(source, /export const CONVERSION_COUNT = 5/);
    const cashUi = readFileSync(new URL("../../components/grove/pitch-cash.tsx", import.meta.url), "utf8");
    const cashSvg = readFileSync(new URL("./pitch-cash-svg.ts", import.meta.url), "utf8");
    const market = readFileSync(new URL("../../components/grove/market-row.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(cashUi, /PILE_VALUE\s*=/);
    assert.doesNotMatch(cashSvg, /PILE_VALUE\s*=/);
    assert.doesNotMatch(market, /\b1000\b/);
    assert.doesNotMatch(cashUi, /\$1,000/);
  });

  it("renders 1, 2, 3 and 4 piles as distinct counts without labels", () => {
    assert.equal(pileCountForAmount(200), 1);
    assert.equal(pileCountForAmount(400), 2);
    assert.equal(pileCountForAmount(600), 3);
    assert.equal(pileCountForAmount(800), 4);
    assert.equal(pitchCashModel(200).kind, "piles");
    assert.equal(pitchCashModel(800).tagValue, null);
    const ui = readFileSync(new URL("./pitch-cash-svg.ts", import.meta.url), "utf8");
    assert.match(ui, /data-cash-pile=/);
    assert.match(ui, /data-cash-bill=/);
    assert.match(ui, /BILL_FACE/);
    assert.match(ui, /BILL_PANEL/);
    assert.match(ui, /BILL_INK/);
    assert.doesNotMatch(ui, /pile \{/);
  });

  it("shows four piles at $999 and a tagged bag at $1,000", () => {
    const under = pitchCashModel(999);
    assert.equal(under.kind, "piles");
    assert.equal(under.pileCount, 4);
    assert.equal(under.tagValue, null);
    const bag = pitchCashModel(1000);
    assert.equal(bag.kind, "bag");
    assert.equal(bag.pileCount, 0);
    assert.equal(bag.bagTier, 1);
    assert.equal(bag.tagValue, "$1k");
    assert.equal(formatCashTag(1000), "$1k");
    assert.equal(formatCashTag(2080), "$2.1k");
    const ui = readFileSync(new URL("./pitch-cash-svg.ts", import.meta.url), "utf8");
    assert.match(ui, /data-cash-tag/);
    assert.match(ui, /data-bag-bills/);
    assert.match(ui, /esc\(input\.tag\)/);
  });

  it("crosses the threshold both ways", () => {
    assert.equal(cashKindForAmount(999), "piles");
    assert.equal(cashKindForAmount(1000), "bag");
    assert.equal(cashKindForAmount(1000), "bag");
    assert.equal(cashKindForAmount(999), "piles");
    assert.equal(pitchCashModel(999).pileCount, 4);
    assert.equal(pitchCashModel(1000).kind, "bag");
    assert.equal(pitchCashModel(1400).kind, "mixed");
    assert.equal(pitchCashModel(999).kind, "piles");
  });

  it("keeps T1–T5 belly widths distinct", () => {
    assert.equal(bagTierForAmount(1000), 1);
    assert.equal(bagTierForAmount(1499), 1);
    assert.equal(bagTierForAmount(1500), 2);
    assert.equal(bagTierForAmount(1999), 2);
    assert.equal(bagTierForAmount(2000), 3);
    assert.equal(bagTierForAmount(2999), 3);
    assert.equal(bagTierForAmount(3000), 4);
    assert.equal(bagTierForAmount(3999), 4);
    assert.equal(bagTierForAmount(4000), 5);
    const widths = ([1, 2, 3, 4, 5] as const).map((tier) => bagBellyWidth(tier));
    assert.deepEqual(widths, [34, 42, 50, 60, 70]);
    assert.equal(new Set(widths).size, 5);
    const compact = layoutPitchCash(1000, "compact");
    assert.equal(compact.bagWidth, 34);
    assert.equal(layoutPitchCash(1000, "desktop").bagWidth, 34);
  });

  it("converts every five piles into a bag and keeps leftover piles", () => {
    assert.equal(bagCountForAmount(1000), 1);
    assert.equal(pileCountForAmount(1000), 0);
    assert.equal(bagCountForAmount(1400), 1);
    assert.equal(pileCountForAmount(1400), 2);
    assert.equal(pitchCashModel(1400).kind, "mixed");
    assert.equal(bagCountForAmount(2400), 2);
    assert.equal(pileCountForAmount(2400), 2);
    assert.equal(pitchCashModel(2400).kind, "mixed");
    assert.equal(cashKindForAmount(1400), "mixed");
  });

  it("clusters cash deterministically with at most three items in a horizontal line", () => {
    const first = layoutCashCluster({ amount: 800, seed: "clinic", viewport: "desktop" });
    const again = layoutCashCluster({ amount: 800, seed: "clinic", viewport: "desktop" });
    const other = layoutCashCluster({ amount: 800, seed: "rb", viewport: "desktop" });
    assert.deepEqual(first.items.map((item) => [item.x, item.y]), again.items.map((item) => [item.x, item.y]));
    assert.notDeepEqual(first.items.map((item) => [item.x, item.y]), other.items.map((item) => [item.x, item.y]));
    for (const amount of [200, 600, 1000, 1400, 2400]) {
      for (const viewport of ["desktop", "tile"] as const) {
        const cluster = layoutCashCluster({ amount, seed: "clinic", viewport });
        assert.ok(cluster.items.length >= 1);
        assert.ok(cashItemsInHorizontalLine(cluster.items) <= MAX_CASH_IN_ROW);
        for (const item of cluster.items) {
          assert.ok(item.x >= 0);
          assert.ok(item.y >= 0);
          assert.ok(item.x + item.width <= cluster.width + 0.01);
          assert.ok(item.y + item.height <= cluster.height + 0.01);
        }
      }
    }
    const twelve = layoutCashCluster({ amount: 2400, seed: "clinic", viewport: "desktop" });
    assert.equal(twelve.items.filter((item) => item.kind === "bag").length, 2);
    assert.equal(twelve.items.filter((item) => item.kind === "pile").length, 2);
    const depths = twelve.items.map((item) => item.zIndex);
    assert.deepEqual(depths, [...depths].sort((a, b) => a - b));
  });

  it("reads empty as a fold, distinct from a single pile", () => {
    const empty = pitchCashModel(0);
    assert.equal(empty.kind, "empty");
    assert.equal(empty.pileCount, 0);
    const one = pitchCashModel(200);
    assert.equal(one.kind, "piles");
    assert.equal(one.pileCount, 1);
    const ui = readFileSync(new URL("./pitch-cash-svg.ts", import.meta.url), "utf8");
    assert.match(ui, /data-cash-empty/);
    assert.match(ui, /EMPTY_FOLD/);
    assert.match(ui, /BILL_FACE/);
  });

  it("maps tie condition from cash status", () => {
    assert.equal(tieConditionForStatus("paid"), "tight");
    assert.equal(tieConditionForStatus("sent"), "frayed");
    assert.equal(tieConditionForStatus("overdue"), "loose");
    assert.equal(tieConditionForStatus("draft"), "plain");
    const ui = readFileSync(new URL("./pitch-cash-svg.ts", import.meta.url), "utf8");
    assert.match(ui, /data-tie-condition="tight"/);
    assert.match(ui, /data-tie-condition="frayed"/);
    assert.match(ui, /data-tie-condition="loose"/);
  });

  it("speaks amount and status in the pitch label, never pile counts", () => {
    assert.equal(
      pitchAriaLabel({ pitch: 4, name: "Lumen", amount: 800, status: "overdue", invoiceCount: 2 }),
      "Pitch 4, Lumen, 800 dollars, overdue, 2 invoices",
    );
    assert.doesNotMatch(
      pitchAriaLabel({ pitch: 1, name: "Behavioral Care R.B", amount: 800, status: "draft", invoiceCount: 1 }),
      /pile/,
    );
  });
});

describe("market row pitch contract", () => {
  it("makes the whole pitch one tab stop with aria-hidden cash", () => {
    const market = readFileSync(new URL("../../components/grove/market-row.tsx", import.meta.url), "utf8");
    const cash = readFileSync(new URL("../../components/grove/pitch-cash.tsx", import.meta.url), "utf8");
    assert.match(market, /<button\s+type="button"\s+className="market-pitch"/);
    assert.match(market, /aria-label=\{pitchAriaLabel/);
    assert.match(cash, /aria-hidden="true"/);
    const pitchFn = market.slice(market.indexOf("function PitchButton"), market.indexOf("function PitchInvoiceSheet"));
    assert.equal((pitchFn.match(/<button/g) ?? []).length, 1);
    assert.doesNotMatch(pitchFn, /tabIndex=\{?[1-9]/);
  });
});
