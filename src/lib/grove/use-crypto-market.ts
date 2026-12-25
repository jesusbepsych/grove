import { useCallback, useEffect, useRef, useState } from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import {
  CLIENT_REFRESH_MS,
  type CoinQuote,
  type CryptoQuotePayload,
  type WatchlistCoin,
} from "./crypto";

export type CryptoMarketState = {
  coins: WatchlistCoin[];
  quotes: CoinQuote[];
  updatedAt: string | null;
  stale: boolean;
  status: "loading" | "ready" | "error" | "pages";
  error: string;
};

const EMPTY: CryptoMarketState = {
  coins: [],
  quotes: [],
  updatedAt: null,
  stale: false,
  status: "loading",
  error: "",
};

const QUOTE_STORE = "grove.crypto.quotes";

function readStoredQuotes(): { quotes: CoinQuote[]; updatedAt: string | null } {
  if (typeof sessionStorage === "undefined") return { quotes: [], updatedAt: null };
  try {
    const raw = sessionStorage.getItem(QUOTE_STORE);
    if (!raw) return { quotes: [], updatedAt: null };
    const parsed = JSON.parse(raw) as { quotes?: CoinQuote[]; updatedAt?: string | null };
    return { quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [], updatedAt: parsed.updatedAt ?? null };
  } catch {
    return { quotes: [], updatedAt: null };
  }
}

function writeStoredQuotes(quotes: CoinQuote[], updatedAt: string | null) {
  if (typeof sessionStorage === "undefined" || !quotes.length) return;
  try {
    sessionStorage.setItem(QUOTE_STORE, JSON.stringify({ quotes, updatedAt }));
  } catch {
    // Ignore quota issues; the live request is the source of truth.
  }
}

function mergeQuotes(primary: CoinQuote[], fallback: CoinQuote[]): CoinQuote[] {
  if (primary.length) return primary;
  return fallback;
}

type WatchlistResponse = CryptoQuotePayload & {
  ok?: boolean;
  error?: string;
  coins?: WatchlistCoin[];
};

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export function useCryptoMarket(enabled = true) {
  const staticSite = isStaticPagesRuntime();
  const [state, setState] = useState<CryptoMarketState>(staticSite ? { ...EMPTY, status: "pages" } : EMPTY);
  const stateRef = useRef(state);
  stateRef.current = state;

  const applyWatchlist = useCallback((body: WatchlistResponse) => {
    const stored = readStoredQuotes();
    const quotes = mergeQuotes(body.quotes ?? [], stored.quotes);
    const updatedAt = body.updatedAt ?? stored.updatedAt ?? new Date().toISOString();
    writeStoredQuotes(quotes, updatedAt);
    setState({
      coins: body.coins ?? [],
      quotes,
      updatedAt,
      stale: body.stale === true || (!(body.quotes ?? []).length && stored.quotes.length > 0),
      status: "ready",
      error: "",
    });
  }, []);

  const load = useCallback(async () => {
    if (staticSite) {
      setState((current) => ({ ...current, status: "pages" }));
      return;
    }
    try {
      const response = await fetch("/api/crypto/watchlist", { headers: { accept: "application/json" } });
      const body = await readJson<WatchlistResponse>(response);
      if (response.status === 429 || body.stale) {
        const stored = readStoredQuotes();
        setState((current) => {
          const quotes = mergeQuotes(body.quotes ?? [], current.quotes.length ? current.quotes : stored.quotes);
          const updatedAt = body.updatedAt ?? current.updatedAt ?? stored.updatedAt;
          writeStoredQuotes(quotes, updatedAt);
          return {
            coins: body.coins ?? current.coins,
            quotes,
            updatedAt,
            stale: true,
            status: quotes.length || (body.coins ?? current.coins).length ? "ready" : "error",
            error: body.error || "Prices are resting for a moment.",
          };
        });
        return;
      }
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load the marketplace.");
      applyWatchlist(body);
    } catch (error) {
      setState((current) => ({
        ...current,
        stale: current.quotes.length > 0,
        status: current.quotes.length > 0 ? "ready" : "error",
        error: error instanceof Error ? error.message : "Could not load the marketplace.",
      }));
    }
  }, [applyWatchlist, staticSite]);

  const mutate = useCallback(
    async (payload: unknown) => {
      const response = await fetch("/api/crypto/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await readJson<WatchlistResponse>(response);
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not update the watchlist.");
      applyWatchlist(body);
      return body;
    },
    [applyWatchlist],
  );

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled || staticSite) return;
    let timer = 0;
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(tick, CLIENT_REFRESH_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void load();
        start();
      } else {
        window.clearInterval(timer);
      }
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, load, staticSite]);

  return { ...state, reload: load, mutate, staticSite };
}

export async function searchCrypto(query: string): Promise<{ hits: Array<{ id: string; symbol: string; name: string; iconUrl: string; marketCapRank: number | null }>; stale: boolean }> {
  const response = await fetch(`/api/crypto/search?query=${encodeURIComponent(query)}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson<{ ok?: boolean; error?: string; hits?: Array<{ id: string; symbol: string; name: string; iconUrl: string; marketCapRank: number | null }>; stale?: boolean }>(response);
  if (!response.ok || body.ok === false) throw new Error(body.error || "Could not search coins.");
  return { hits: body.hits ?? [], stale: body.stale === true };
}

export async function loadTrending(): Promise<CryptoQuotePayload> {
  const response = await fetch("/api/crypto/markets", { headers: { accept: "application/json" } });
  const body = await readJson<CryptoQuotePayload & { ok?: boolean; error?: string }>(response);
  if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load today's specials.");
  return body;
}

export async function loadCoinChart(id: string, days: "1" | "7" | "30") {
  const response = await fetch(`/api/crypto/chart?id=${encodeURIComponent(id)}&days=${days}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson<{ ok?: boolean; error?: string; points?: Array<{ t: number; price: number }>; stale?: boolean }>(response);
  if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load that chart.");
  return { points: body.points ?? [], stale: body.stale === true };
}
