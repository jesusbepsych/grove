import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

describe("counting house removal", () => {
  it("drops the Counting House route, nav entry, and home envelope card", () => {
    const shell = readFileSync(new URL("../../components/grove/shell.tsx", import.meta.url), "utf8");
    const home = readFileSync(new URL("../../components/grove/calendar-board.tsx", import.meta.url), "utf8");
    const marketplace = readFileSync(new URL("../../components/grove/marketplace.tsx", import.meta.url), "utf8");
    const bots = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
    const dispatch = readFileSync(new URL("../../components/grove/dispatch-log.tsx", import.meta.url), "utf8");
    assert.equal(existsSync(new URL("../../routes/ledger.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../../components/grove/counting-house.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../../components/grove/home-ledger-card.tsx", import.meta.url)), false);
    assert.doesNotMatch(shell, /Counting House/);
    assert.doesNotMatch(shell, /\/ledger/);
    assert.doesNotMatch(home, /HomeLedgerCard/);
    assert.doesNotMatch(home, /Counting House/);
    assert.match(marketplace, /<MarketRow/);
    assert.match(marketplace, /data-crypto-watchlist/);
    assert.match(bots, /MarketRowLink/);
    assert.match(dispatch, /to="\/marketplace"/);
    assert.match(dispatch, /View in Market Row/);
    assert.doesNotMatch(dispatch, /to="\/ledger"/);
  });

  it("keeps the invoice ingest route and painted ledger assets unused", () => {
    assert.equal(existsSync(new URL("../../routes/api/bots/invoices/sync.ts", import.meta.url)), true);
    assert.equal(existsSync(new URL("../../../migrations/0013_ledger_invoices.sql", import.meta.url)), true);
    assert.equal(existsSync(new URL("../../../public/ledger/counting-house-desk.webp", import.meta.url)), false);
    const sync = readFileSync(new URL("../../routes/api/bots/invoices/sync.ts", import.meta.url), "utf8");
    assert.match(sync, /handleInvoiceSyncPost/);
  });

  it("keeps Ledger on the roster and Codex while Market Row uses the new keepers", () => {
    const market = readFileSync(new URL("../../components/grove/market-row.tsx", import.meta.url), "utf8");
    const bots = readFileSync(new URL("../../routes/bots.tsx", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../../components/grove/bot-panel.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(market, /LEDGER_BOT/);
    assert.match(market, /MarketKeepers/);
    assert.match(bots, /ledger/);
    assert.match(panel, /ledger/);
    assert.equal(existsSync(new URL("../../../public/bots/ledger.webp", import.meta.url)), true);
    assert.equal(existsSync(new URL("../../../public/market/barnaby.webp", import.meta.url)), true);
    assert.equal(existsSync(new URL("../../../public/market/flick.webp", import.meta.url)), true);
  });
});
