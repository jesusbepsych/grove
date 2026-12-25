import type { Sql } from "../db.ts";
import {
  HOME_PIN_LIMIT,
  WATCHLIST_LIMIT,
  canPinHome,
  isCoinId,
  nextHomePin,
  normalizeCoinId,
  type WatchlistCoin,
} from "./crypto.ts";

let sqlForTests: Sql | null = null;

/** Test hook so node tests can use an in-memory database without Vite's migration glob. */
export function setCryptoSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

type WatchRow = {
  coin_id: string;
  symbol: string;
  name: string;
  icon_url: string;
  sort_order: number;
  pinned_home: boolean;
};

function rowToCoin(row: WatchRow): WatchlistCoin {
  return {
    coinId: row.coin_id,
    symbol: row.symbol,
    name: row.name,
    iconUrl: row.icon_url,
    sortOrder: Number(row.sort_order ?? 0),
    pinnedHome: row.pinned_home === true,
  };
}

async function requireOwner(userId: string): Promise<string> {
  const { claimGroveOwner } = await import("./grove-owner.server.ts");
  return claimGroveOwner(userId);
}

export async function listWatchlist(userId: string): Promise<WatchlistCoin[]> {
  const ownerId = await requireOwner(userId);
  const sql = await db();
  const rows = await sql.query<WatchRow>(
    `select coin_id, symbol, name, icon_url, sort_order, pinned_home
     from crypto_watchlist
     where user_id = $1
     order by sort_order asc, coin_id asc`,
    [ownerId],
  );
  return rows.map(rowToCoin);
}

export async function addWatchlistCoin(
  userId: string,
  coin: { id: string; symbol: string; name: string; iconUrl: string },
): Promise<WatchlistCoin[]> {
  const ownerId = await requireOwner(userId);
  const coinId = normalizeCoinId(coin.id);
  if (!isCoinId(coinId)) throw new Error("Pick a coin to add.");
  const current = await listWatchlist(ownerId);
  if (current.some((item) => item.coinId === coinId)) return current;
  if (current.length >= WATCHLIST_LIMIT) throw new Error("The watchlist is full.");
  const sql = await db();
  const sortOrder = current.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1;
  const pinnedHome = nextHomePin(current);
  await sql.query(
    `insert into crypto_watchlist (user_id, coin_id, symbol, name, icon_url, sort_order, pinned_home, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, now(), now())
     on conflict (user_id, coin_id) do nothing`,
    [ownerId, coinId, coin.symbol.slice(0, 24), coin.name.slice(0, 80), coin.iconUrl.slice(0, 400), sortOrder, pinnedHome],
  );
  return listWatchlist(ownerId);
}

export async function removeWatchlistCoin(userId: string, coinIdRaw: string): Promise<WatchlistCoin[]> {
  const ownerId = await requireOwner(userId);
  const coinId = normalizeCoinId(coinIdRaw);
  if (!isCoinId(coinId)) throw new Error("Pick a coin to remove.");
  const sql = await db();
  await sql.query("delete from crypto_watchlist where user_id = $1 and coin_id = $2", [ownerId, coinId]);
  return listWatchlist(ownerId);
}

export async function pinWatchlistCoin(userId: string, coinIdRaw: string, pinned: boolean): Promise<WatchlistCoin[]> {
  const ownerId = await requireOwner(userId);
  const coinId = normalizeCoinId(coinIdRaw);
  if (!isCoinId(coinId)) throw new Error("Pick a coin to pin.");
  const current = await listWatchlist(ownerId);
  const coin = current.find((item) => item.coinId === coinId);
  if (!coin) throw new Error("That coin is not on the watchlist.");
  if (pinned && !canPinHome(current, coinId)) {
    throw new Error(`Home can show ${HOME_PIN_LIMIT} coins.`);
  }
  const sql = await db();
  await sql.query(
    "update crypto_watchlist set pinned_home = $3, updated_at = now() where user_id = $1 and coin_id = $2",
    [ownerId, coinId, pinned],
  );
  return listWatchlist(ownerId);
}

export async function reorderWatchlist(userId: string, coinIds: string[]): Promise<WatchlistCoin[]> {
  const ownerId = await requireOwner(userId);
  const current = await listWatchlist(ownerId);
  const known = new Set(current.map((item) => item.coinId));
  const ordered = coinIds.map(normalizeCoinId).filter((id) => known.has(id));
  for (const coin of current) {
    if (!ordered.includes(coin.coinId)) ordered.push(coin.coinId);
  }
  const sql = await db();
  for (let index = 0; index < ordered.length; index += 1) {
    await sql.query(
      "update crypto_watchlist set sort_order = $3, updated_at = now() where user_id = $1 and coin_id = $2",
      [ownerId, ordered[index], index],
    );
  }
  return listWatchlist(ownerId);
}
