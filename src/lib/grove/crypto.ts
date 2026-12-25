export const HOME_PIN_LIMIT = 5;
export const WATCHLIST_LIMIT = 40;
export const PRICE_CACHE_MS = 60_000;
export const SEARCH_CACHE_MS = 20_000;
export const CHART_CACHE_MS = 60_000;
export const CLIENT_REFRESH_MS = 60_000;

export const COINGECKO_CREDIT = "Powered by CoinGecko";
export const COINGECKO_HOME = "https://www.coingecko.com";

export type WatchlistCoin = {
  coinId: string;
  symbol: string;
  name: string;
  iconUrl: string;
  sortOrder: number;
  pinnedHome: boolean;
};

export type CoinSearchHit = {
  id: string;
  symbol: string;
  name: string;
  iconUrl: string;
  marketCapRank: number | null;
};

export type CoinQuote = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  sparkline: number[];
  marketCap: number | null;
  rank: number | null;
  lastUpdated: string | null;
};

export type CoinChartPoint = {
  t: number;
  price: number;
};

export type CoinChartRange = "1" | "7" | "30";

export type CryptoQuotePayload = {
  quotes: CoinQuote[];
  updatedAt: string;
  stale: boolean;
  source: "live" | "cache" | "stale";
};

export type WatchlistAction =
  | { action: "add"; coin: { id: string; symbol: string; name: string; iconUrl: string } }
  | { action: "remove"; coinId: string }
  | { action: "pin"; coinId: string; pinned: boolean }
  | { action: "reorder"; coinIds: string[] };

const COIN_ID = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

export function isCoinId(value: string): boolean {
  return COIN_ID.test(value);
}

export function normalizeCoinId(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function homePinnedCoins(coins: WatchlistCoin[]): WatchlistCoin[] {
  return coins.filter((coin) => coin.pinnedHome).slice(0, HOME_PIN_LIMIT);
}

export function canPinHome(coins: WatchlistCoin[], coinId: string): boolean {
  const current = coins.find((coin) => coin.coinId === coinId);
  if (current?.pinnedHome) return true;
  return coins.filter((coin) => coin.pinnedHome).length < HOME_PIN_LIMIT;
}

export function nextHomePin(coins: WatchlistCoin[]): boolean {
  return coins.filter((coin) => coin.pinnedHome).length < HOME_PIN_LIMIT;
}

export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatChange(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function changeTone(value: number | null | undefined): "up" | "down" | "flat" {
  if (value == null || !Number.isFinite(value) || value === 0) return "flat";
  return value > 0 ? "up" : "down";
}

export function sparklinePath(values: number[], width = 72, height = 24, pad = 1.5): string {
  const points = downsample(values.filter((value) => Number.isFinite(value)), 32);
  if (points.length < 2) return "";
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  return points
    .map((value, index) => {
      const x = pad + (index / (points.length - 1)) * innerW;
      const y = pad + (1 - (value - min) / span) * innerH;
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

export function downsample(values: number[], maxPoints: number): number[] {
  if (values.length <= maxPoints) return values;
  const last = values.length - 1;
  const out: number[] = [];
  for (let i = 0; i < maxPoints; i += 1) {
    const index = Math.round((i / (maxPoints - 1)) * last);
    out.push(values[index]!);
  }
  return out;
}

export function updatedAgoLabel(updatedAt: string | null | undefined, nowMs = Date.now()): string {
  if (!updatedAt) return "Waiting for prices";
  const then = Date.parse(updatedAt);
  if (!Number.isFinite(then)) return "Waiting for prices";
  const seconds = Math.max(0, Math.round((nowMs - then) / 1000));
  if (seconds < 8) return "Updated just now";
  if (seconds < 60) return `Updated ${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Updated ${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `Updated ${hours}h ago`;
}

export function readWatchlistAction(payload: unknown): WatchlistAction {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Body must be JSON.");
  }
  const body = payload as Record<string, unknown>;
  const action = asText(body.action);
  if (action === "add") {
    const coin = body.coin && typeof body.coin === "object" && !Array.isArray(body.coin) ? (body.coin as Record<string, unknown>) : null;
    const id = normalizeCoinId(coin?.id);
    const symbol = asText(coin?.symbol).slice(0, 24);
    const name = asText(coin?.name).slice(0, 80);
    const iconUrl = asText(coin?.iconUrl).slice(0, 400);
    if (!isCoinId(id) || !symbol || !name) throw new Error("Pick a coin to add.");
    return { action: "add", coin: { id, symbol, name, iconUrl } };
  }
  if (action === "remove") {
    const coinId = normalizeCoinId(body.coinId);
    if (!isCoinId(coinId)) throw new Error("Pick a coin to remove.");
    return { action: "remove", coinId };
  }
  if (action === "pin") {
    const coinId = normalizeCoinId(body.coinId);
    if (!isCoinId(coinId)) throw new Error("Pick a coin to pin.");
    return { action: "pin", coinId, pinned: body.pinned === true };
  }
  if (action === "reorder") {
    const coinIds = Array.isArray(body.coinIds) ? body.coinIds.map((value) => normalizeCoinId(value)).filter(isCoinId) : [];
    if (!coinIds.length) throw new Error("Send the watchlist order.");
    return { action: "reorder", coinIds };
  }
  throw new Error("Unknown watchlist action.");
}

export function quoteFromMarketRow(row: Record<string, unknown>): CoinQuote | null {
  const id = normalizeCoinId(row.id);
  if (!isCoinId(id)) return null;
  const spark = row.sparkline_in_7d && typeof row.sparkline_in_7d === "object" ? (row.sparkline_in_7d as { price?: unknown }).price : null;
  const sparkline = Array.isArray(spark) ? spark.map(asFiniteNumber).filter((value): value is number => value != null) : [];
  return {
    id,
    symbol: asText(row.symbol).toUpperCase(),
    name: asText(row.name) || id,
    image: asText(row.image),
    price: asFiniteNumber(row.current_price),
    change1h: asFiniteNumber(row.price_change_percentage_1h_in_currency),
    change24h: asFiniteNumber(row.price_change_percentage_24h_in_currency) ?? asFiniteNumber(row.price_change_percentage_24h),
    change7d: asFiniteNumber(row.price_change_percentage_7d_in_currency),
    sparkline,
    marketCap: asFiniteNumber(row.market_cap),
    rank: asFiniteNumber(row.market_cap_rank),
    lastUpdated: asText(row.last_updated) || null,
  };
}

export function searchHitsFromPayload(payload: unknown): CoinSearchHit[] {
  const record = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : null;
  const coins = Array.isArray(record?.coins) ? record.coins : [];
  const hits: CoinSearchHit[] = [];
  for (const item of coins) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const id = normalizeCoinId(row.id);
    if (!isCoinId(id)) continue;
    hits.push({
      id,
      symbol: asText(row.symbol).toUpperCase(),
      name: asText(row.name) || id,
      iconUrl: asText(row.large) || asText(row.thumb),
      marketCapRank: asFiniteNumber(row.market_cap_rank),
    });
    if (hits.length >= 12) break;
  }
  return hits;
}

export function chartPointsFromPayload(payload: unknown): CoinChartPoint[] {
  const record = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : null;
  const prices = Array.isArray(record?.prices) ? record.prices : [];
  const points: CoinChartPoint[] = [];
  for (const item of prices) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const t = asFiniteNumber(item[0]);
    const price = asFiniteNumber(item[1]);
    if (t == null || price == null) continue;
    points.push({ t, price });
  }
  return points;
}

export function readChartRange(value: unknown): CoinChartRange {
  return value === "7" || value === "30" ? value : "1";
}
