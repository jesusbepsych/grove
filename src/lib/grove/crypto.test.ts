import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "../db.ts";
import { setCalendarSqlForTests } from "./calendar-store.server.ts";
import { claimGroveOwner, setGroveOwnerSqlForTests } from "./grove-owner.server.ts";
import {
  HOME_PIN_LIMIT,
  canPinHome,
  formatChange,
  formatUsd,
  homePinnedCoins,
  readWatchlistAction,
  searchHitsFromPayload,
  sparklinePath,
  updatedAgoLabel,
} from "./crypto.ts";
import {
  addWatchlistCoin,
  listWatchlist,
  pinWatchlistCoin,
  removeWatchlistCoin,
  setCryptoSqlForTests,
} from "./crypto-store.server.ts";
import {
  coinGeckoConfig,
  fetchQuotes,
  resetCoinGeckoCacheForTests,
  searchCoins,
  setCoinGeckoFetchForTests,
  setCoinGeckoKeyForTests,
  setCoinGeckoNowForTests,
} from "./coingecko.server.ts";

function toSql(pg: PGlite): Sql {
  const sql = (async <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1] ?? ""}`;
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as unknown as Sql;
  sql.query = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => {
    const result = await pg.query<T>(text, params);
    return result.rows;
  };
  return sql;
}

async function withWatchDb(run: (sql: Sql) => Promise<void>): Promise<void> {
  const pg = new PGlite();
  await pg.exec(readFileSync(new URL("../../../migrations/0001_calendar_sync.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0002_calendar_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0006_mailroom.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0007_bot_dispatches.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0009_mail_dispatch_owner.sql", import.meta.url), "utf8"));
  await pg.exec(readFileSync(new URL("../../../migrations/0010_crypto_watchlist.sql", import.meta.url), "utf8"));
  const sql = toSql(pg);
  setCalendarSqlForTests(sql);
  setGroveOwnerSqlForTests(sql);
  setCryptoSqlForTests(sql);
  try {
    await run(sql);
  } finally {
    setCalendarSqlForTests(null);
    setGroveOwnerSqlForTests(null);
    setCryptoSqlForTests(null);
    await pg.close();
  }
}

describe("crypto helpers", () => {
  it("formats prices, change, and a sparkline path", () => {
    assert.equal(formatUsd(61234.5), "$61,234.50");
    assert.equal(formatChange(1.234), "+1.23%");
    assert.equal(formatChange(-2), "-2.00%");
    assert.match(sparklinePath([1, 3, 2, 4]), /^M/);
    assert.equal(updatedAgoLabel(new Date(1_000).toISOString(), 12_000), "Updated 11s ago");
  });

  it("reads watchlist actions and search hits", () => {
    const add = readWatchlistAction({
      action: "add",
      coin: { id: "Solana", symbol: "SOL", name: "Solana", iconUrl: "https://example.com/sol.png" },
    });
    assert.equal(add.action, "add");
    if (add.action === "add") assert.equal(add.coin.id, "solana");
    const hits = searchHitsFromPayload({
      coins: [{ id: "solana", name: "Solana", symbol: "sol", large: "https://img/sol.png", market_cap_rank: 7 }],
    });
    assert.equal(hits[0]?.id, "solana");
    assert.equal(hits[0]?.symbol, "SOL");
  });
});

describe("crypto watchlist store", () => {
  it("adds, lists, pins, and removes coins for the owner", async () => {
    await withWatchDb(async () => {
      await claimGroveOwner("user:owner");
      const added = await addWatchlistCoin("user:owner", {
        id: "solana",
        symbol: "SOL",
        name: "Solana",
        iconUrl: "https://img/sol.png",
      });
      assert.equal(added.length, 1);
      assert.equal(added[0]?.coinId, "solana");
      assert.equal(added[0]?.pinnedHome, true);
      const listed = await listWatchlist("user:owner");
      assert.equal(listed[0]?.symbol, "SOL");
      const unpinned = await pinWatchlistCoin("user:owner", "solana", false);
      assert.equal(unpinned[0]?.pinnedHome, false);
      const pinned = await pinWatchlistCoin("user:owner", "solana", true);
      assert.equal(pinned[0]?.pinnedHome, true);
      const removed = await removeWatchlistCoin("user:owner", "solana");
      assert.equal(removed.length, 0);
    });
  });

  it("caps Home pins at five coins", async () => {
    await withWatchDb(async () => {
      await claimGroveOwner("user:owner");
      const ids = ["bitcoin", "ethereum", "solana", "cardano", "dogecoin", "ripple"];
      for (const id of ids) {
        await addWatchlistCoin("user:owner", { id, symbol: id.slice(0, 3).toUpperCase(), name: id, iconUrl: "" });
      }
      const coins = await listWatchlist("user:owner");
      assert.equal(homePinnedCoins(coins).length, HOME_PIN_LIMIT);
      assert.equal(coins.find((coin) => coin.coinId === "ripple")?.pinnedHome, false);
      assert.equal(canPinHome(coins, "ripple"), false);
      await assert.rejects(() => pinWatchlistCoin("user:owner", "ripple", true), /Home can show 5 coins/);
      await pinWatchlistCoin("user:owner", "bitcoin", false);
      const after = await pinWatchlistCoin("user:owner", "ripple", true);
      assert.equal(after.find((coin) => coin.coinId === "ripple")?.pinnedHome, true);
      assert.equal(homePinnedCoins(after).length, HOME_PIN_LIMIT);
    });
  });

  it("hides the watchlist from anyone who is not the claimed owner", async () => {
    await withWatchDb(async () => {
      await claimGroveOwner("user:owner");
      await addWatchlistCoin("user:owner", { id: "bitcoin", symbol: "BTC", name: "Bitcoin", iconUrl: "" });
      await assert.rejects(() => claimGroveOwner("user:other"), /Unauthorized/);
      await assert.rejects(() => listWatchlist("user:other"), /Unauthorized/);
      await assert.rejects(
        () => addWatchlistCoin("user:other", { id: "ethereum", symbol: "ETH", name: "Ethereum", iconUrl: "" }),
        /Unauthorized/,
      );
    });
  });
});

describe("coingecko cache and keys", () => {
  it("selects the demo key header when the secret is set, otherwise keyless", () => {
    setCoinGeckoKeyForTests("demo-key");
    const keyed = coinGeckoConfig();
    assert.equal(keyed.mode, "demo");
    assert.equal(keyed.headers["x-cg-demo-api-key"], "demo-key");
    setCoinGeckoKeyForTests(null);
    const keyless = coinGeckoConfig();
    assert.equal(keyless.mode, "keyless");
    assert.equal(keyless.headers["x-cg-demo-api-key"], undefined);
    setCoinGeckoKeyForTests(undefined);
  });

  it("caches market quotes for about a minute and serves stale prices after a 429", async () => {
    resetCoinGeckoCacheForTests();
    setCoinGeckoKeyForTests(null);
    let now = 1_000_000;
    setCoinGeckoNowForTests(() => now);
    let calls = 0;
    setCoinGeckoFetchForTests(async () => {
      calls += 1;
      if (calls === 1) {
        return Response.json([
          {
            id: "solana",
            symbol: "sol",
            name: "Solana",
            image: "https://img/sol.png",
            current_price: 140,
            price_change_percentage_24h: 2.5,
            price_change_percentage_24h_in_currency: 2.5,
            sparkline_in_7d: { price: [130, 135, 140] },
          },
        ]);
      }
      return new Response("slow down", { status: 429 });
    });
    try {
      const first = await fetchQuotes(["solana"]);
      assert.equal(first.source, "live");
      assert.equal(first.quotes[0]?.price, 140);
      const cached = await fetchQuotes(["solana"]);
      assert.equal(cached.source, "cache");
      assert.equal(calls, 1);
      now += 61_000;
      const stale = await fetchQuotes(["solana"]);
      assert.equal(stale.stale, true);
      assert.equal(stale.source, "stale");
      assert.equal(stale.quotes[0]?.price, 140);
      assert.equal(calls, 2);
    } finally {
      setCoinGeckoFetchForTests(null);
      setCoinGeckoNowForTests(null);
      setCoinGeckoKeyForTests(undefined);
      resetCoinGeckoCacheForTests();
    }
  });

  it("caches search briefly", async () => {
    resetCoinGeckoCacheForTests();
    setCoinGeckoKeyForTests(null);
    let now = 5_000;
    setCoinGeckoNowForTests(() => now);
    let calls = 0;
    setCoinGeckoFetchForTests(async (url) => {
      calls += 1;
      assert.match(String(url), /\/search\?query=sol/);
      return Response.json({
        coins: [{ id: "solana", name: "Solana", symbol: "SOL", large: "https://img/sol.png", market_cap_rank: 7 }],
      });
    });
    try {
      const first = await searchCoins("sol");
      const second = await searchCoins("sol");
      assert.equal(first.hits[0]?.id, "solana");
      assert.equal(second.hits[0]?.id, "solana");
      assert.equal(calls, 1);
      now += 21_000;
      await searchCoins("sol");
      assert.equal(calls, 2);
    } finally {
      setCoinGeckoFetchForTests(null);
      setCoinGeckoNowForTests(null);
      setCoinGeckoKeyForTests(undefined);
      resetCoinGeckoCacheForTests();
    }
  });
});

describe("crypto routes", () => {
  it("keeps marketplace routes on the claimed owner id", () => {
    const watchlist = readFileSync(new URL("../../routes/api/crypto/watchlist.ts", import.meta.url), "utf8");
    const search = readFileSync(new URL("../../routes/api/crypto/search.ts", import.meta.url), "utf8");
    const chart = readFileSync(new URL("../../routes/api/crypto/chart.ts", import.meta.url), "utf8");
    assert.match(watchlist, /requireCryptoOwner/);
    assert.match(watchlist, /listWatchlist\(userId\)/);
    assert.match(search, /requireCryptoOwner/);
    assert.match(chart, /requireCryptoOwner/);
    assert.doesNotMatch(watchlist, /COINGECKO_DEMO_API_KEY/);
    assert.equal(existsSync(new URL("../../routes/api/crypto/markets.ts", import.meta.url)), false);
  });
});

describe("marketplace stall", () => {
  it("shows only watchlist coins and drops today's specials", () => {
    const marketplace = readFileSync(new URL("../../components/grove/marketplace.tsx", import.meta.url), "utf8");
    const marketHook = readFileSync(new URL("./use-crypto-market.ts", import.meta.url), "utf8");
    const gecko = readFileSync(new URL("./coingecko.server.ts", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");

    assert.doesNotMatch(marketplace, /Today's specials/);
    assert.doesNotMatch(marketplace, /loadTrending/);
    assert.doesNotMatch(marketplace, /SpecialCrate/);
    assert.doesNotMatch(marketplace, /pick a special/);
    assert.match(marketplace, /data-crypto-watchlist/);
    assert.match(marketplace, /data-crypto-empty/);
    assert.match(marketplace, /The hooks are empty/);
    assert.match(marketplace, /Search a coin above and hang it on the stall/);
    assert.match(marketplace, /data-crypto-search/);
    assert.match(marketplace, /data-crypto-add=\{hit\.id\}/);
    assert.match(marketplace, /Watchlist boards/);
    assert.match(marketplace, /HOME_PIN_LIMIT/);
    assert.match(marketplace, /data-crypto-detail/);
    assert.match(marketplace, /CryptoCredit/);
    assert.match(marketplace, /data-stall-piece/);
    assert.doesNotMatch(marketHook, /loadTrending/);
    assert.doesNotMatch(marketHook, /\/api\/crypto\/markets/);
    assert.doesNotMatch(gecko, /fetchTrendingQuotes/);
    assert.doesNotMatch(gecko, /trendingCache/);
    assert.match(gecko, /params\.set\("ids", ids\.join\(","\)\)/);
    assert.doesNotMatch(gecko, /market_cap_desc/);
    assert.match(styles, /\.crypto-empty \{/);
    assert.match(styles, /\.crypto-awning \{/);
  });
});
