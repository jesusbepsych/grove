import { env } from "../env.server.ts";
import {
  CHART_CACHE_MS,
  PRICE_CACHE_MS,
  SEARCH_CACHE_MS,
  chartPointsFromPayload,
  isCoinId,
  normalizeCoinId,
  quoteFromMarketRow,
  readChartRange,
  searchHitsFromPayload,
  type CoinChartPoint,
  type CoinChartRange,
  type CoinQuote,
  type CoinSearchHit,
  type CryptoQuotePayload,
} from "./crypto.ts";

export type CoinGeckoMode = "demo" | "keyless";

export type CoinGeckoConfig = {
  mode: CoinGeckoMode;
  baseUrl: string;
  headers: Record<string, string>;
};

type CacheEntry<T> = {
  value: T;
  fetchedAt: number;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DEMO_BASE = "https://api.coingecko.com/api/v3";
const KEYLESS_GAP_MS = 1_100;
const DEMO_GAP_MS = 250;

let fetchForTests: FetchLike | null = null;
let nowForTests: (() => number) | null = null;
let keyForTests: string | null | undefined;
let lastOutboundAt = 0;
let outboundChain: Promise<void> = Promise.resolve();

const searchCache = new Map<string, CacheEntry<CoinSearchHit[]>>();
const quoteCache = new Map<string, CacheEntry<CoinQuote[]>>();
const quoteById = new Map<string, CacheEntry<CoinQuote>>();
const chartCache = new Map<string, CacheEntry<CoinChartPoint[]>>();
const trendingCache: { entry: CacheEntry<CoinQuote[]> | null } = { entry: null };

export function setCoinGeckoFetchForTests(fetchImpl: FetchLike | null): void {
  fetchForTests = fetchImpl;
}

export function setCoinGeckoNowForTests(now: (() => number) | null): void {
  nowForTests = now;
}

export function setCoinGeckoKeyForTests(key: string | null | undefined): void {
  keyForTests = key;
}

export function resetCoinGeckoCacheForTests(): void {
  searchCache.clear();
  quoteCache.clear();
  quoteById.clear();
  chartCache.clear();
  trendingCache.entry = null;
  lastOutboundAt = 0;
  outboundChain = Promise.resolve();
}

function nowMs(): number {
  return nowForTests ? nowForTests() : Date.now();
}

function readDemoKey(): string | undefined {
  if (keyForTests !== undefined) return keyForTests || undefined;
  return env("COINGECKO_DEMO_API_KEY");
}

/** Demo key when present; otherwise the public keyless API. */
export function coinGeckoConfig(): CoinGeckoConfig {
  const key = readDemoKey();
  if (key) {
    return {
      mode: "demo",
      baseUrl: DEMO_BASE,
      headers: { accept: "application/json", "x-cg-demo-api-key": key },
    };
  }
  return {
    mode: "keyless",
    baseUrl: DEMO_BASE,
    headers: { accept: "application/json" },
  };
}

function fetchImpl(): FetchLike {
  return fetchForTests ?? fetch;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pacedFetch(url: string, headers: Record<string, string>): Promise<Response> {
  const gap = coinGeckoConfig().mode === "demo" ? DEMO_GAP_MS : KEYLESS_GAP_MS;
  const run = outboundChain.then(async () => {
    const wait = Math.max(0, lastOutboundAt + gap - nowMs());
    if (wait > 0 && !nowForTests) await sleep(wait);
    lastOutboundAt = nowMs();
    return fetchImpl()(url, { headers });
  });
  outboundChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

class CoinGeckoError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function getJson(path: string): Promise<unknown> {
  const config = coinGeckoConfig();
  const response = await pacedFetch(`${config.baseUrl}${path}`, config.headers);
  if (response.status === 429) throw new CoinGeckoError(429, "CoinGecko is rate-limiting requests.");
  if (!response.ok) throw new CoinGeckoError(response.status, `CoinGecko returned ${response.status}.`);
  return response.json();
}

function fresh<T>(entry: CacheEntry<T> | undefined | null, ttl: number): T | null {
  if (!entry) return null;
  return nowMs() - entry.fetchedAt <= ttl ? entry.value : null;
}

function quoteKey(ids: string[]): string {
  return [...ids].sort().join(",");
}

function marketsPath(ids: string[]): string {
  const params = new URLSearchParams({
    vs_currency: "usd",
    sparkline: "true",
    price_change_percentage: "1h,24h,7d",
  });
  if (ids.length) params.set("ids", ids.join(","));
  else {
    params.set("order", "market_cap_desc");
    params.set("per_page", "8");
    params.set("page", "1");
  }
  return `/coins/markets?${params.toString()}`;
}

function parseQuotes(payload: unknown): CoinQuote[] {
  if (!Array.isArray(payload)) return [];
  const quotes: CoinQuote[] = [];
  for (const item of payload) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const quote = quoteFromMarketRow(item as Record<string, unknown>);
    if (quote) quotes.push(quote);
  }
  return quotes;
}

export async function searchCoins(query: string): Promise<{ hits: CoinSearchHit[]; stale: boolean; updatedAt: string }> {
  const needle = query.trim().toLowerCase();
  if (needle.length < 1) return { hits: [], stale: false, updatedAt: new Date(nowMs()).toISOString() };
  const cached = searchCache.get(needle);
  const live = fresh(cached, SEARCH_CACHE_MS);
  if (live) return { hits: live, stale: false, updatedAt: new Date(cached!.fetchedAt).toISOString() };
  try {
    const payload = await getJson(`/search?query=${encodeURIComponent(needle)}`);
    const hits = searchHitsFromPayload(payload);
    const fetchedAt = nowMs();
    searchCache.set(needle, { value: hits, fetchedAt });
    return { hits, stale: false, updatedAt: new Date(fetchedAt).toISOString() };
  } catch (error) {
    if (cached) return { hits: cached.value, stale: true, updatedAt: new Date(cached.fetchedAt).toISOString() };
    throw error;
  }
}

export async function fetchQuotes(ids: string[]): Promise<CryptoQuotePayload> {
  const unique = [...new Set(ids.map(normalizeCoinId).filter(isCoinId))];
  if (!unique.length) {
    return { quotes: [], updatedAt: new Date(nowMs()).toISOString(), stale: false, source: "live" };
  }
  const key = quoteKey(unique);
  const cached = quoteCache.get(key);
  const live = fresh(cached, PRICE_CACHE_MS);
  if (live) {
    return { quotes: live, updatedAt: new Date(cached!.fetchedAt).toISOString(), stale: false, source: "cache" };
  }
  try {
    const payload = await getJson(marketsPath(unique));
    const quotes = parseQuotes(payload);
    const fetchedAt = nowMs();
    quoteCache.set(key, { value: quotes, fetchedAt });
    for (const quote of quotes) quoteById.set(quote.id, { value: quote, fetchedAt });
    return { quotes, updatedAt: new Date(fetchedAt).toISOString(), stale: false, source: "live" };
  } catch (error) {
    if (cached) {
      return { quotes: cached.value, updatedAt: new Date(cached.fetchedAt).toISOString(), stale: true, source: "stale" };
    }
    const fallback = unique
      .map((id) => quoteById.get(id))
      .filter((entry): entry is CacheEntry<CoinQuote> => Boolean(entry));
    if (fallback.length) {
      const fetchedAt = Math.min(...fallback.map((entry) => entry.fetchedAt));
      return {
        quotes: fallback.map((entry) => entry.value),
        updatedAt: new Date(fetchedAt).toISOString(),
        stale: true,
        source: "stale",
      };
    }
    throw error;
  }
}

export async function fetchTrendingQuotes(): Promise<CryptoQuotePayload> {
  const live = fresh(trendingCache.entry, PRICE_CACHE_MS);
  if (live) {
    return {
      quotes: live,
      updatedAt: new Date(trendingCache.entry!.fetchedAt).toISOString(),
      stale: false,
      source: "cache",
    };
  }
  try {
    const payload = await getJson(marketsPath([]));
    const quotes = parseQuotes(payload);
    const fetchedAt = nowMs();
    trendingCache.entry = { value: quotes, fetchedAt };
    return { quotes, updatedAt: new Date(fetchedAt).toISOString(), stale: false, source: "live" };
  } catch (error) {
    if (trendingCache.entry) {
      return {
        quotes: trendingCache.entry.value,
        updatedAt: new Date(trendingCache.entry.fetchedAt).toISOString(),
        stale: true,
        source: "stale",
      };
    }
    throw error;
  }
}

export async function fetchCoinChart(
  coinIdRaw: string,
  daysRaw: unknown,
): Promise<{ id: string; days: CoinChartRange; points: CoinChartPoint[]; stale: boolean; updatedAt: string }> {
  const id = normalizeCoinId(coinIdRaw);
  if (!isCoinId(id)) throw new Error("Pick a coin.");
  const days = readChartRange(daysRaw);
  const key = `${id}:${days}`;
  const cached = chartCache.get(key);
  const live = fresh(cached, CHART_CACHE_MS);
  if (live) return { id, days, points: live, stale: false, updatedAt: new Date(cached!.fetchedAt).toISOString() };
  try {
    const payload = await getJson(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`);
    const points = chartPointsFromPayload(payload);
    const fetchedAt = nowMs();
    chartCache.set(key, { value: points, fetchedAt });
    return { id, days, points, stale: false, updatedAt: new Date(fetchedAt).toISOString() };
  } catch (error) {
    if (cached) {
      return { id, days, points: cached.value, stale: true, updatedAt: new Date(cached.fetchedAt).toISOString() };
    }
    throw error;
  }
}

export function coinGeckoStatus(error: unknown): number {
  return error instanceof CoinGeckoError ? error.status : 502;
}
